import Builder from "@/discord/globals/classes/command/global"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize } from "discord.js"

import blink, { BlinkError, BlinkPaymentStatus, fromUnits, toUnits } from "@/globals/classes/blink"
import { Cooldown } from "@/globals/classes/cooldown"

const BLINK_ADDRESS = /^([a-z0-9_]{3,50})@blink\.sv$/

export default new Builder()
	.build((builder) => builder
		.setName("withdraw")
		.setDescription("Withdraw related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("address")
			.setDescription("Set the Blink address your withdrawals are sent to.")
			.addStringOption((option) => option
				.setName("address")
				.setDescription("Your Blink address, for example name@blink.sv")
				.setRequired(true)
			)
		)
		.addSubcommandGroup((group) => group
			.setName("satoshi")
			.setDescription("Satoshi related commands.")
			.addSubcommand((subcommand) => subcommand
				.setName("everything")
				.setDescription("Withdraw all your satoshi to your wallet.")
			)
			.addSubcommand((subcommand) => subcommand
				.setName("specific")
				.setDescription("Withdraw a specific amount of satoshi to your wallet.")
				.addIntegerOption((option) => option
					.setName("amount")
					.setDescription("The amount of satoshi you want to withdraw.")
					.setRequired(true)
				)
			)
		)
		.addSubcommandGroup((group) => group
			.setName("usd")
			.setDescription("USD related commands.")
			.addSubcommand((subcommand) => subcommand
				.setName("everything")
				.setDescription("Withdraw all your USD to your wallet.")
			)
			.addSubcommand((subcommand) => subcommand
				.setName("specific")
				.setDescription("Withdraw a specific amount of USD to your wallet.")
				.addNumberOption((option) => option
					.setName("amount")
					.setDescription("The amount of USD you want to withdraw.")
					.setRequired(true)
					.setMinValue(0.01)
				)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })
		const reply = (content: string) => ctx.interaction.editReply({
			components: [ctx.Text(content)],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) return await reply("Your account is restricted, suspended, or terminated. You cannot use this command.")

		await user.createIfNotExists()
		const dbUserId = (await user.getId())!
		const group = ctx.interaction.options.getSubcommandGroup(false)

		if (!group) {
			const address = ctx.interaction.options.getString("address", true).trim().toLowerCase(),
				username = address.match(BLINK_ADDRESS)?.[1]
			if (!username) return await reply("That is not a Blink address. It should look like `name@blink.sv`.")
			try {
				await blink.resolveUsername(username, 'satoshi')
			} catch (error: any) {
				ctx.logger().text(`Blink address lookup failed for user ${dbUserId}: ${error.message}`).error()
				return await reply("That Blink address could not be found. Please check it and try again.")
			}
			await user.walletDatabase.setAddress(dbUserId, address)
			return await reply(`Your withdrawals will now be sent to **${address}**.`)
		}

		if (await new Cooldown(userId, 'withdraw').isActive()) return await reply("You are on cooldown. Please wait before withdrawing again.")

		const currency = group === 'satoshi' ? 'satoshi' as const : 'usd' as const
		const isEverything = ctx.interaction.options.getSubcommand(true) === 'everything'

		const address = await user.walletDatabase.getAddress(dbUserId, currency)
		if (!address) return await reply("Please set your Blink address first with `/withdraw address`.")

		const limit = (await user.settingStorage.getSettings()).withdrawal.limits[currency] as number,
			remaining = toUnits(currency, limit - await user.withdrawDatabase.getDailyTotal(dbUserId, currency)),
			overLimit = `You can withdraw up to ${limit} ${currency.toUpperCase()} per day, ${fromUnits(currency, Math.max(remaining, 0))} ${currency.toUpperCase()} is left.`

		let units: number
		if (isEverything) {
			const balances = await user.getBalances()
			units = toUnits(currency, Number(balances.find((b) => b.currency === currency)?.amount ?? 0))
			if (units <= 0) return await reply("You have no balance to withdraw.")
			if (remaining <= 0) return await reply(overLimit)
			units = Math.min(units, remaining)
		} else {
			units = toUnits(currency, currency === 'satoshi'
				? ctx.interaction.options.getInteger("amount", true)
				: ctx.interaction.options.getNumber("amount", true))
			if (units <= 0) return await reply("Please enter an amount above zero.")
			if (units > remaining) return await reply(overLimit)
		}

		const amount = fromUnits(currency, units)
		if (!await user.hasBalance(currency, amount)) return await reply("Insufficient balance for this withdrawal.")

		// everything that can fail without moving money happens before the balance is touched
		let recipient: string, withdrawal: Awaited<ReturnType<typeof user.withdrawDatabase.create>>
		try {
			recipient = await blink.resolveUsername(address.split('@')[0], currency)
			await blink.getWalletId(currency)
			withdrawal = await user.withdrawDatabase.create({
				userId: dbUserId,
				walletId: (await user.walletDatabase.get(dbUserId, 'blink_wallet'))!.id,
				currency,
				amount: amount.toString(),
				status: 'pending'
			})
		} catch (error: any) {
			ctx.logger().text(`Withdrawal could not start for user ${dbUserId}: ${error.message}`).error()
			return await reply("Your withdrawal could not be started and nothing was taken from your balance. Please try again later.")
		}

		if (!await user.balanceDatabase.deduct(dbUserId, currency, amount)) {
			await user.withdrawDatabase.setStatus(withdrawal.id, 'cancelled')
			return await reply("Insufficient balance for this withdrawal.")
		}
		await new Cooldown(userId, 'withdraw').set(60 * 60 * 1000)

		let status: BlinkPaymentStatus
		try {
			status = await blink.payWallet(currency, recipient, units, `LNWallet withdrawal #${withdrawal.id}`)
		} catch (error: any) {
			// without a clear refusal the payment may have gone through, refunding could pay twice
			status = error instanceof BlinkError && error.rejected ? 'FAILURE' : 'PENDING'
			ctx.logger().text(`Withdrawal #${withdrawal.id} of user ${dbUserId} is ${status}: ${error.message}`).error()
		}

		if (status === 'FAILURE') {
			await user.withdrawDatabase.setStatus(withdrawal.id, 'failed')
			await user.balanceDatabase.credit(dbUserId, currency, amount)
			await new Cooldown(userId, 'withdraw').clear()
			return await reply("Blink refused the payment, so the amount was returned to your balance. Please try again later.")
		}
		if (status === 'SUCCESS') await user.withdrawDatabase.setStatus(withdrawal.id, 'completed')

		const container = new ContainerBuilder()
			.setAccentColor(0xff9900)
			.addTextDisplayComponents(
				(td) => td.setContent(status === 'SUCCESS'
					? "## 💸 Withdrawal Sent"
					: "## ⏳ Withdrawal Pending\nBlink has not confirmed the payment yet.")
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Amount:** ${amount} ${currency.toUpperCase()}\n**To:** ${address}\n**Withdrawal:** #${withdrawal.id}`)
			)

		return await ctx.interaction.editReply({
			components: [container],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})
	})
