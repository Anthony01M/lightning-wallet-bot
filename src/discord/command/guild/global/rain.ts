import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize } from "discord.js"

import db from "@/globals/database"
import { rain } from "@/schema"

import { Cooldown } from "@/globals/classes/cooldown"
import { createPendingAction, getConfirmationComponents } from "@/discord/button/confirm/huge-amount"

export default new Builder()
	.build((builder) => builder
		.setName("rain")
		.setDescription("Rain related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("Rain a specific amount of Satoshi to a specific amount of users.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi to rain.")
				.setRequired(true)
				.setMinValue(1)
			)
			.addNumberOption((option) => option
				.setName("users")
				.setDescription("The amount of users to rain to.")
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(250)
			)
			.addBooleanOption((option) => option
				.setName("equal")
				.setDescription("Whether to rain the same amount to each user.")
				.setRequired(true)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("Rain a specific amount of USD to a specific amount of users.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD to rain.")
				.setRequired(true)
				.setMinValue(0.01)
			)
			.addNumberOption((option) => option
				.setName("users")
				.setDescription("The amount of users to rain to.")
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(250)
			)
			.addBooleanOption((option) => option
				.setName("equal")
				.setDescription("Whether to rain the same amount to each user.")
				.setRequired(true)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		const guildId = ctx.interaction.guildId!
		const currency = ctx.interaction.options.getSubcommand(true)
		const amount = ctx.interaction.options.getNumber("amount", true)
		const numUsers = ctx.interaction.options.getNumber("users", true)
		const isEqualDistribution = ctx.interaction.options.getBoolean("equal", true)

		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot create a rain.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const guild = ctx.classManager.getGuild(guildId)
		if (await guild.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("This guild is restricted, suspended, or terminated. You cannot create a rain.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(userId, 'rain').isActive()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You are on cooldown. Please wait before creating another rain.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		await user.createIfNotExists()
		const dbUserId = (await user.getId())!

		const balances = await user.getBalances()
		const balanceEntry = balances.find(b => b.currency === currency)
		let hasEnough = false
		if (currency === 'satoshi') {
			const available = BigInt(balanceEntry?.amount || '0')
			const needed = BigInt(amount)
			hasEnough = available >= needed
		} else {
			const available = parseFloat(balanceEntry?.amount || '0')
			hasEnough = available >= amount
		}

		if (!hasEnough) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Insufficient balance to create this rain.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await user.isHugeAmount(amount, currency)) {
			const actionId = createPendingAction(userId, guildId, "rain", currency, amount, { numUsers, isEqual: isEqualDistribution })
			const container = new ContainerBuilder()
				.setAccentColor(0xffcc00)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚠️ Confirm Large Rain\nYou are about to rain **${amount} ${currency.toUpperCase()}** to ${numUsers} users.\nThis is a large amount. Are you sure?`)
				)
				.addActionRowComponents(
					(row) => row.addComponents(
						...getConfirmationComponents(actionId).flatMap(r => r.components)
					)
				)
			return await ctx.interaction.editReply({
				components: [container],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (currency === 'satoshi') {
			const newAmount = (BigInt(balanceEntry?.amount || '0') - BigInt(amount)).toString()
			await user.balanceDatabase.setAmount(dbUserId, 'satoshi', newAmount)
		} else {
			const newAmount = (parseFloat(balanceEntry?.amount || '0') - amount).toFixed(8)
			await user.balanceDatabase.setAmount(dbUserId, 'usd', newAmount)
		}

		await db.insert(rain).values({
			createdByUserId: dbUserId,
			currency: currency as any,
			totalAmount: amount.toString(),
			maxParticipants: numUsers,
			isPerPersonAmount: isEqualDistribution,
			isActive: true
		})

		const amountPerUser = isEqualDistribution
			? amount.toFixed(8)
			: `up to ${(amount / numUsers).toFixed(8)}`

		await new Cooldown(userId, 'rain').set(10000)

		const container = new ContainerBuilder()
			.setAccentColor(0x00b300)
			.addTextDisplayComponents(
				(td) => td.setContent("## 🌧️ Rain Created")
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Currency:** ${currency.toUpperCase()}\n**Total Amount:** ${amount}\n**Max Users:** ${numUsers}\n**Amount Per User:** ${amountPerUser}\n**Distribution:** ${isEqualDistribution ? "Equal" : "Random"}`)
			)

		return await ctx.interaction.editReply({
			components: [container],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})
	})
