import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize, ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js"

import { Cooldown } from "@/globals/classes/cooldown"
import { createPendingAction, getConfirmationComponents } from "@/discord/button/confirm/huge-amount"

function parseDuration(durationStr: string | null): Date | null {
	if (!durationStr) return new Date(Date.now() + 10 * 60 * 1000)

	const match = durationStr.match(/^(\d+)([smhd])$/)
	if (!match) return null

	const value = parseInt(match[1])
	const unit = match[2]

	let ms = 0
	switch (unit) {
		case 's': ms = value * 1000; break
		case 'm': ms = value * 60 * 1000; break
		case 'h': ms = value * 60 * 60 * 1000; break
		case 'd': ms = value * 24 * 60 * 60 * 1000; break
	}

	const minMs = 1 * 60 * 1000
	const maxMs = 24 * 60 * 60 * 1000

	if (ms < minMs || ms > maxMs) return null

	return new Date(Date.now() + ms)
}

export default new Builder()
	.build((builder) => builder
		.setName("drop")
		.setDescription("Drop related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("Drop a specific amount of Satoshi for a specific duration, and a description should you add.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi to drop.")
				.setRequired(true)
				.setMinValue(10)
			)
			.addStringOption((option) => option
				.setName("description")
				.setDescription("The description of the drop.")
				.setRequired(false)
			)
			.addStringOption((option) => option
				.setName("duration")
				.setDescription("The duration of the drop (minimum: 1 minute, maximum: 24 hours).")
				.setRequired(false)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("Drop a specific amount of USD for a specific duration, and a description should you add.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD to drop.")
				.setRequired(true)
				.setMinValue(0.01)
			)
			.addStringOption((option) => option
				.setName("description")
				.setDescription("The description of the drop.")
				.setRequired(false)
			)
			.addStringOption((option) => option
				.setName("duration")
				.setDescription("The duration of the drop (minimum: 1 minute, maximum: 24 hours).")
				.setRequired(false)
			)
		)
	)
	.listen(async (ctx) => {
		const user = ctx.user
		const guild = ctx.guild
		if (!guild) {
			return await ctx.interaction.reply({
				components: [ctx.Text("This command can only be used in a guild.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const currency = ctx.interaction.options.getSubcommand(true)
		const amount = ctx.interaction.options.getNumber("amount", true)
		const description = ctx.interaction.options.getString("description", false)
		const durationStr = ctx.interaction.options.getString("duration", false)
		const locale = ctx.interaction.locale || ctx.interaction.guildLocale || 'en-US'

		if (await user.isRestricted()) {
			return await ctx.interaction.reply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot create a drop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await guild.isRestricted()) {
			return await ctx.interaction.reply({
				components: [ctx.Text("This guild is restricted, suspended, or terminated. You cannot create a drop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(ctx.interaction.user.id, 'drop').isActive()) {
			return await ctx.interaction.reply({
				components: [ctx.Text("You are on cooldown. Please wait before creating another drop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const expiresAt = parseDuration(durationStr)
		if (!expiresAt) {
			return await ctx.interaction.reply({
				components: [ctx.Text("Invalid duration format. Use format like '10m', '1h' (minimum 1 minute, maximum 24 hours).")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		await user.createIfNotExists()
		const dbUserId = (await user.getId())!

		try {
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
				return await ctx.interaction.reply({
					components: [ctx.Text("Insufficient balance to create this drop.")],
					flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
				})
			}
		} catch (e: any) {
			ctx.logger().text(`Failed to verify balance for user ${dbUserId}: ${e.message}`).error()
			return await ctx.interaction.reply({
				components: [ctx.Text("Failed to verify your balance. Please try again later.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await user.isHugeAmount(amount, currency)) {
			const actionId = createPendingAction(ctx.interaction.user.id, ctx.interaction.guildId, "drop_confirm", currency, amount, { description, durationStr })
			const container = new ContainerBuilder()
				.setAccentColor(0xffcc00)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚠️ Confirm Large Drop\nYou are about to drop **${amount} ${currency.toUpperCase()}**.\nThis is a large amount. Are you sure?`)
				)
				.addActionRowComponents(
					(row) => row.addComponents(
						...getConfirmationComponents(actionId).flatMap(r => r.components)
					)
				)
			return await ctx.interaction.reply({
				components: [container],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const balances = await user.getBalances()
		const balanceEntry = balances.find(b => b.currency === currency)
		if (currency === 'satoshi') {
			const newAmount = (BigInt(balanceEntry?.amount || '0') - BigInt(amount)).toString()
			await user.balanceDatabase.setAmount(dbUserId, 'satoshi', newAmount)
		} else {
			const newAmount = (parseFloat(balanceEntry?.amount || '0') - amount).toFixed(8)
			await user.balanceDatabase.setAmount(dbUserId, 'usd', newAmount)
		}

		const newDrop = await user.dropDatabase.create({
			createdByUserId: dbUserId,
			currency: currency as any,
			totalAmount: amount.toString(),
			remainingAmount: amount.toString(),
			description: description || undefined,
			expiresAt,
			isActive: true
		})

		const created = newDrop[0]

		let joinLabel = 'Join Drop'
		try {
			joinLabel = ctx.translation('discord', locale, 'drop.button.title')
		} catch {
		}

		const container = new ContainerBuilder()
			.setAccentColor(0x00b300)
			.addTextDisplayComponents(
				(td) => td.setContent("## 💰 Drop Created")
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Currency:** ${currency.toUpperCase()}\n**Amount:** ${amount}\n**Expires:** <t:${Math.floor(expiresAt.getTime() / 1000)}:R>${description ? `\n**Description:** ${description}` : ""}`)
			)
			.addActionRowComponents(
				(row) => row.addComponents(
					new ButtonBuilder()
						.setCustomId(`drop_join:${created.id}`)
						.setLabel(joinLabel)
						.setStyle(ButtonStyle.Primary)
				)
			)

		await ctx.interaction.reply({
			components: [container],
			flags: MessageFlags.IsComponentsV2
		})

		const replyMessage = await ctx.interaction.fetchReply()
		await user.dropDatabase.update(created.id, {
			messageId: replyMessage.id
		})

		await new Cooldown(ctx.interaction.user.id, 'drop').set(10000)

		return replyMessage
	})
