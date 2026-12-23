import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize } from "discord.js"

import db from "@/globals/database"
import { minedrop } from "@/schema"

import { Cooldown } from "@/globals/classes/cooldown"
import { createPendingAction, getConfirmationComponents } from "@/discord/button/confirm/huge-amount"

function parseDuration(durationStr: string | null): Date | null {
	if (!durationStr) return null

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

	const minMs = 15 * 1000
	const maxMs = 24 * 60 * 60 * 1000

	if (ms < minMs || ms > maxMs) return null

	return new Date(Date.now() + ms)
}

export default new Builder()
	.build((builder) => builder
		.setName("minedrop")
		.setDescription("Mine-Drop related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("Mine-Drop a specific amount of Satoshi to a duration if specified.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi to mine-drop.")
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(5000)
			)
			.addStringOption((option) => option
				.setName("grid")
				.setDescription("The grid layout for the mine-drop.")
				.setChoices(
					{ name: "3x3", value: "3x3" },
					{ name: "3x4", value: "3x4" },
					{ name: "3x5", value: "3x5" },
					{ name: "4x3", value: "4x3" },
					{ name: "4x4", value: "4x4" },
					{ name: "4x5", value: "4x5" },
					{ name: "5x3", value: "5x3" },
					{ name: "5x4", value: "5x4" },
					{ name: "5x5", value: "5x5" }
				)
				.setRequired(false)
			)
			.addStringOption((option) => option
				.setName("duration")
				.setDescription("The duration for the mine-drop (min: 15 seconds, max: 24 hours), if not specified, permanent.")
				.setRequired(false)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("Mine-Drop a specific amount of USD to a duration if specified.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD to mine-drop.")
				.setRequired(true)
				.setMinValue(0.01)
				.setMaxValue(5)
			)
			.addStringOption((option) => option
				.setName("grid")
				.setDescription("The grid layout for the mine-drop.")
				.setChoices(
					{ name: "3x3", value: "3x3" },
					{ name: "3x4", value: "3x4" },
					{ name: "3x5", value: "3x5" },
					{ name: "4x3", value: "4x3" },
					{ name: "4x4", value: "4x4" },
					{ name: "4x5", value: "4x5" },
					{ name: "5x3", value: "5x3" },
					{ name: "5x4", value: "5x4" },
					{ name: "5x5", value: "5x5" }
				)
				.setRequired(false)
			)
			.addStringOption((option) => option
				.setName("duration")
				.setDescription("The duration for the mine-drop (min: 15 seconds, max: 24 hours), if not specified, permanent.")
				.setRequired(false)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		const guildId = ctx.interaction.guildId!
		const currency = ctx.interaction.options.getSubcommand(true)
		const amount = ctx.interaction.options.getNumber("amount", true)
		const grid = ctx.interaction.options.getString("grid", false) || "3x3"
		const durationStr = ctx.interaction.options.getString("duration", false)

		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot create a minedrop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const guild = ctx.classManager.getGuild(guildId)
		if (await guild.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("This guild is restricted, suspended, or terminated. You cannot create a minedrop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const expiresAt = durationStr ? parseDuration(durationStr) : null

		if (durationStr && !expiresAt) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Invalid duration format. Use format like '15s', '10m', '1h' (minimum 15 seconds, maximum 24 hours).")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const _u = ctx.classManager.getUser(userId)
		await _u.createIfNotExists()
		const dbUserId = (await _u.getId())!

		const balances = await _u.getBalances()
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
				components: [ctx.Text("Insufficient balance to create this minedrop.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await user.isHugeAmount(amount, currency)) {
			const actionId = createPendingAction(userId, guildId, "minedrop", currency, amount, { grid, durationStr })
			const container = new ContainerBuilder()
				.setAccentColor(0xffcc00)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚠️ Confirm Large Minedrop\nYou are about to create a minedrop of **${amount} ${currency.toUpperCase()}**.\nThis is a large amount. Are you sure?`)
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
			await _u.balanceDatabase.setAmount(dbUserId, 'satoshi', newAmount)
		} else {
			const newAmount = (parseFloat(balanceEntry?.amount || '0') - amount).toFixed(8)
			await _u.balanceDatabase.setAmount(dbUserId, 'usd', newAmount)
		}

		const newMinedrop = await db.insert(minedrop).values({
			createdByUserId: dbUserId,
			currency: currency as any,
			amount: amount.toString(),
			expiresAt: expiresAt || undefined,
			isActive: true
		}).returning()

		await new Cooldown(userId, 'minedrop').set(10000)

		const container = new ContainerBuilder()
			.setAccentColor(0x00b300)
			.addTextDisplayComponents(
				(td) => td.setContent("## ⛏️ Minedrop Created")
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Currency:** ${currency.toUpperCase()}\n**Amount:** ${amount}\n**Grid:** ${grid}\n${expiresAt ? `**Expires:** <t:${Math.floor(expiresAt.getTime() / 1000)}:R>` : "**Duration:** Permanent"}`)
			)

		return await ctx.interaction.editReply({
			components: [container],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})
	})
