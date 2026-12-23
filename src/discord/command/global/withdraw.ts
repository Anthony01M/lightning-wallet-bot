import Builder from "@/discord/globals/classes/command/global"

import { MessageFlags, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize } from "discord.js"

import blink from "@/globals/classes/blink"
import { Cooldown } from "@/globals/classes/cooldown"
import { User } from "@/discord/globals/classes/user"

export default new Builder()
	.build((builder) => builder
		.setName("withdraw")
		.setDescription("Withdraw related commands.")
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

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot use this command.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(userId, 'withdraw').isActive()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You are on cooldown. Please wait before withdrawing again.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		await user.createIfNotExists()
		const dbUserId = (await user.getId())!

		const currency = ctx.interaction.options.getSubcommandGroup(true) === 'satoshi' ? 'satoshi' : 'usd'
		const isEverything = ctx.interaction.options.getSubcommand(true) === 'everything'

		const balances = await user.getBalances()
		const balanceEntry = balances.find(b => b.currency === currency)
		const availableBalance = balanceEntry?.amount || '0'

		let withdrawAmount: number
		if (isEverything) {
			withdrawAmount = currency === 'satoshi' ? parseInt(availableBalance) : parseFloat(availableBalance)
		} else {
			withdrawAmount = currency === 'satoshi'
				? ctx.interaction.options.getInteger("amount", true)
				: ctx.interaction.options.getNumber("amount", true)
		}

		if (withdrawAmount <= 0) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You have no balance to withdraw.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		let hasEnough = false
		if (currency === 'satoshi') {
			hasEnough = BigInt(availableBalance) >= BigInt(withdrawAmount)
		} else {
			hasEnough = parseFloat(availableBalance) >= withdrawAmount
		}

		if (!hasEnough) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Insufficient balance for this withdrawal.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const wallets = await user.getWallets()
		const wallet = wallets.find((w: any) => w.provider === 'blink')
		if (!wallet) {
			return await ctx.interaction.editReply({
				components: [
					ctx.Text("You don't have a Blink wallet linked. Please set up your wallet first.")
				],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		try {
			if (currency === 'satoshi') {
				const newBalance = (BigInt(availableBalance) - BigInt(withdrawAmount)).toString()
				await user.balanceDatabase.setAmount(dbUserId, 'satoshi', newBalance)
			} else {
				const newBalance = (parseFloat(availableBalance) - withdrawAmount).toFixed(8)
				await user.balanceDatabase.setAmount(dbUserId, 'usd', newBalance)
			}

			await user.withdrawDatabase.create({
				userId: dbUserId,
				walletId: wallet.id,
				currency,
				amount: withdrawAmount.toString(),
				status: 'completed'
			})

			await new Cooldown(userId, 'withdraw').set(60 * 60 * 1000)

			const container = new ContainerBuilder()
				.setAccentColor(0xff9900)
				.addTextDisplayComponents(
					(td) => td.setContent(`## 💸 Withdrawal Processed\nYour withdrawal has been successfully processed.`)
				)
				.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
				.addTextDisplayComponents(
					(td) => td.setContent(`**Amount:** ${withdrawAmount} ${currency.toUpperCase()}\n**Status:** Completed`)
				)

			return await ctx.interaction.editReply({
				components: [container],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		} catch (error: any) {
			ctx.logger().text(`Withdrawal error for user ${dbUserId}: ${error.message}`).error()
			return await ctx.interaction.editReply({
				components: [ctx.Text("An error occurred while processing your withdrawal. Please try again later.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}
	})
