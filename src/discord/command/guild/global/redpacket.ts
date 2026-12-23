import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags, ContainerBuilder, SeparatorSpacingSize } from "discord.js"

import db from "@/globals/database"
import { redpacket } from "@/schema"

import { Cooldown } from "@/globals/classes/cooldown"
import { createPendingAction, getConfirmationComponents } from "@/discord/button/confirm/huge-amount"

export default new Builder()
	.build((builder) => builder
		.setName("redpacket")
		.setDescription("Red-Packet related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("Red-Packet a specific amount of Satoshi for a specific duration, and a description should you add.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi to red-packet.")
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(15000)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("Red-Packet a specific amount of USD for a specific duration, and a description should you add.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD to red-packet.")
				.setRequired(true)
				.setMinValue(0.01)
				.setMaxValue(15)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		const guildId = ctx.interaction.guildId!
		const currency = ctx.interaction.options.getSubcommand(true)
		const amount = ctx.interaction.options.getNumber("amount", true)

		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot create a red-packet.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		const guild = ctx.classManager.getGuild(guildId)
		if (await guild.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("This guild is restricted, suspended, or terminated. You cannot create a red-packet.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(userId, 'redpacket').isActive()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You are on cooldown. Please wait before creating another red-packet.")],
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
				components: [ctx.Text("Insufficient balance to create this red-packet.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await user.isHugeAmount(amount, currency)) {
			const actionId = createPendingAction(userId, guildId, "redpacket", currency, amount)
			const container = new ContainerBuilder()
				.setAccentColor(0xffcc00)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚠️ Confirm Large Red-Packet\nYou are about to create a red-packet of **${amount} ${currency.toUpperCase()}**.\nThis is a large amount. Are you sure?`)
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

		await db.insert(redpacket).values({
			createdByUserId: dbUserId,
			currency: currency as any,
			amount: amount.toString()
		})

		await new Cooldown(userId, 'redpacket').set(10000)

		const container = new ContainerBuilder()
			.setAccentColor(0x00b300)
			.addTextDisplayComponents(
				(td) => td.setContent("## 🧧 Red-Packet Created")
			)
			.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
			.addTextDisplayComponents(
				(td) => td.setContent(`**Currency:** ${currency.toUpperCase()}\n**Amount:** ${amount}\n**Status:** Waiting for someone to claim`)
			)

		return await ctx.interaction.editReply({
			components: [container],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
		})
	})
