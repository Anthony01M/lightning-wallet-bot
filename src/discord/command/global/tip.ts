import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize } from "discord.js"

import { Cooldown } from "@/globals/classes/cooldown"

import { createPendingAction, getConfirmationComponents } from "@/discord/button/confirm/huge-amount"

export default new Builder()
	.build((builder) => builder
		.setName("tip")
		.setDescription("Tip related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("Tip a specific amount of Satoshi to a user.")
			.addUserOption((option) => option
				.setName("user")
				.setDescription("The user to tip.")
				.setRequired(true)
			)
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi to tip.")
				.setRequired(true)
				.setMinValue(1)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("Tip a specific amount of USD to a user.")
			.addUserOption((option) => option
				.setName("user")
				.setDescription("The user to tip.")
				.setRequired(true)
			)
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD to tip.")
				.setRequired(true)
				.setMinValue(0.01)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		const currency = ctx.interaction.options.getSubcommand(true)
		const amount = ctx.interaction.options.getNumber("amount", true)
		const recipientUser = ctx.interaction.options.getUser("user", true)

		if (recipientUser.id === userId) {
			return await ctx.interaction.reply({
				components: [ctx.Text("You cannot tip yourself.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (recipientUser.bot) {
			return await ctx.interaction.reply({
				components: [ctx.Text("You cannot tip bots.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot use this command.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(userId, 'tip').isActive()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You are on cooldown. Please wait before tipping again.")],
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
				components: [ctx.Text("Insufficient balance.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await user.isHugeAmount(amount, currency)) {
			const actionId = createPendingAction(userId, ctx.interaction.guildId, "tip", currency, amount, { recipientDiscordId: recipientUser.id })
			const container = new ContainerBuilder()
				.setAccentColor(0xffcc00)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚠️ Confirm Large Tip\nYou are about to tip **${amount} ${currency.toUpperCase()}** to <@${recipientUser.id}>.\nThis is a large amount. Are you sure?`)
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

		const recipient = ctx.classManager.getUser(recipientUser.id)
		await recipient.createIfNotExists()
		const recipientDbId = (await recipient.getId())!

		if (currency === 'satoshi') {
			const newAmount = (BigInt(balanceEntry?.amount || '0') - BigInt(amount)).toString()
			await user.balanceDatabase.setAmount(dbUserId, 'satoshi', newAmount)
		} else {
			const newAmount = (parseFloat(balanceEntry?.amount || '0') - amount).toFixed(8)
			await user.balanceDatabase.setAmount(dbUserId, 'usd', newAmount)
		}

		const recipientBalances = await recipient.getBalances()
		const recipientBalance = recipientBalances.find(b => b.currency === currency)
		if (currency === 'satoshi') {
			const newAmount = (BigInt(recipientBalance?.amount || '0') + BigInt(amount)).toString()
			await recipient.balanceDatabase.setAmount(recipientDbId, 'satoshi', newAmount)
		} else {
			const newAmount = (parseFloat(recipientBalance?.amount || '0') + amount).toFixed(8)
			await recipient.balanceDatabase.setAmount(recipientDbId, 'usd', newAmount)
		}

		await new Cooldown(userId, 'tip').set(10000)

		const container = new ContainerBuilder()
			.setAccentColor(0x00b300)
			.addTextDisplayComponents(
				(td) => td.setContent(`## 💸 Tip Sent`)
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Amount:** ${amount} ${currency.toUpperCase()}\n**To:** <@${recipientUser.id}>`)
			)

		return await ctx.interaction.editReply({
			components: [container],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})
	})
