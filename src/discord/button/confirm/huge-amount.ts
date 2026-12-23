import Builder from "@/discord/globals/classes/button"

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize } from "discord.js"

import { Cooldown } from "@/globals/classes/cooldown"
import db from "@/globals/database"
import { rain, redpacket, minedrop } from "@/schema"

const pendingActions = new Map<string, {
	userId: string
	guildId: string | null
	action: string
	currency: string
	amount: number
	params: Record<string, any>
	createdAt: number
}>()

export function createPendingAction(userId: string, guildId: string | null, action: string, currency: string, amount: number, params: Record<string, any> = {}): string {
	const id = Math.random().toString(36).substring(2, 10)
	pendingActions.set(id, { userId, guildId, action, currency, amount, params, createdAt: Date.now() })
	setTimeout(() => pendingActions.delete(id), 5 * 60 * 1000)
	return id
}

export function getPendingAction(id: string) {
	return pendingActions.get(id) ?? null
}

export function deletePendingAction(id: string) {
	pendingActions.delete(id)
}

function parseDuration(durationStr: string): Date | null {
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
	return new Date(Date.now() + ms)
}

function v2Reply(content: string, accentColor?: number) {
	const container = new ContainerBuilder()
	if (accentColor) container.setAccentColor(accentColor)
	container.addTextDisplayComponents((td) => td.setContent(content))
	return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }
}

function v2ReplyEdit(content: string, accentColor?: number) {
	const container = new ContainerBuilder()
	if (accentColor) container.setAccentColor(accentColor)
	container.addTextDisplayComponents((td) => td.setContent(content))
	return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral }
}

export default new Builder()
	.setName("huge_confirm")
	.listen(async (ctx, actionId: string) => {
		const pending = getPendingAction(actionId)
		if (!pending) return await ctx.interaction.reply(v2Reply("This confirmation has expired or already been processed."))
		if (pending.userId !== ctx.interaction.user.id) return await ctx.interaction.reply(v2Reply("This confirmation is not for you."))

		deletePendingAction(actionId)
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		try {
			// the commands only start their cooldown when no confirmation is needed
			await new Cooldown(pending.userId, pending.action).set(10000)
			switch (pending.action) {
				case "tip": {
					const { recipientDiscordId } = pending.params
					const sender = ctx.classManager.getUser(pending.userId)
					await sender.createIfNotExists()
					const senderId = (await sender.getId())!
					const recipient = ctx.classManager.getUser(recipientDiscordId)
					await recipient.createIfNotExists()
					const recipientId = (await recipient.getId())!

					if (!await sender.balanceDatabase.deduct(senderId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await recipient.balanceDatabase.credit(recipientId, pending.currency, pending.amount)

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 💸 Tip Sent"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(`**Amount:** ${pending.amount} ${pending.currency.toUpperCase()}\n**To:** <@${recipientDiscordId}>`))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "rain": {
					const { numUsers, isEqual } = pending.params
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await user.balanceDatabase.deduct(dbUserId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await db.insert(rain).values({ createdByUserId: dbUserId, currency: pending.currency as any, totalAmount: pending.amount.toString(), maxParticipants: numUsers, isPerPersonAmount: isEqual, isActive: true })

					const amountPerUser = isEqual ? pending.amount.toFixed(8) : `up to ${(pending.amount / numUsers).toFixed(8)}`

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 🌧️ Rain Created"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Currency:** ${pending.currency.toUpperCase()}\n**Total Amount:** ${pending.amount}\n**Max Users:** ${numUsers}\n**Amount Per User:** ${amountPerUser}\n**Distribution:** ${isEqual ? "Equal" : "Random"}`
						))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "redpacket": {
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await user.balanceDatabase.deduct(dbUserId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await db.insert(redpacket).values({ createdByUserId: dbUserId, currency: pending.currency as any, amount: pending.amount.toString() })

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 🧧 Red-Packet Created"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Currency:** ${pending.currency.toUpperCase()}\n**Amount:** ${pending.amount}\n**Status:** Waiting for someone to claim`
						))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "minedrop": {
					const { grid, durationStr } = pending.params
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await user.balanceDatabase.deduct(dbUserId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					const expiresAt = durationStr ? parseDuration(durationStr) : null

					await db.insert(minedrop).values({ createdByUserId: dbUserId, currency: pending.currency as any, amount: pending.amount.toString(), expiresAt: expiresAt || undefined, isActive: true })

					const durationText = expiresAt ? `<t:${Math.floor(expiresAt.getTime() / 1000)}:R>` : "Permanent"

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 💣 Minedrop Created"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Currency:** ${pending.currency.toUpperCase()}\n**Amount:** ${pending.amount}\n**Grid:** ${grid}\n**Expires:** ${durationText}`
						))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "code_generate": {
					const { durationStr, maxRedemptions, codeAmount, isPerPersonAmount } = pending.params
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await user.balanceDatabase.deduct(dbUserId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					function generateCode(): string { return Math.random().toString(36).substring(2, 12).toUpperCase() }
					let code = generateCode()
					for (let i = 0; i < 5; i++) { const existing = await user.codeDatabase.findByCode(code); if (!existing) break; code = generateCode() }

					let expiresAt = durationStr ? parseDuration(durationStr) : null
					if (!expiresAt) expiresAt = new Date(Date.now() + 10 * 60 * 1000)
					const minMs = 10 * 60 * 1000, maxMs = 30 * 24 * 60 * 60 * 1000
					if (expiresAt.getTime() - Date.now() < minMs || expiresAt.getTime() - Date.now() > maxMs) expiresAt = new Date(Date.now() + 10 * 60 * 1000)

					await user.codeDatabase.createGeneration({ creatorId: dbUserId, code, currency: pending.currency as any, amount: codeAmount.toString(), maxRedemptions, isPerPersonAmount, expiresAt })

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 🎟️ Code Generated"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Code:** \`${code}\`\n**Amount:** ${codeAmount} ${pending.currency.toUpperCase()}${isPerPersonAmount ? " each" : maxRedemptions > 1 ? " shared" : ""}\n**Max Uses:** ${maxRedemptions}\n**You Paid:** ${pending.amount} ${pending.currency.toUpperCase()}\n**Expires:** <t:${Math.floor(expiresAt.getTime() / 1000)}:f>`
						))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "drop": {
					const { description, durationStr } = pending.params
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await user.balanceDatabase.deduct(dbUserId, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					const expiresAt = parseDuration(durationStr ?? "10m")!
					const [created] = await user.dropDatabase.create({ createdByUserId: dbUserId, currency: pending.currency as any, totalAmount: pending.amount.toString(), remainingAmount: pending.amount.toString(), description: description || undefined, expiresAt, isActive: true })

					let joinLabel = "Join Drop"
					try { joinLabel = ctx.translation("discord", ctx.interaction.locale, "drop.button.title") } catch { }

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 💰 Drop Created"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Currency:** ${pending.currency.toUpperCase()}\n**Amount:** ${pending.amount}\n**Expires:** <t:${Math.floor(expiresAt.getTime() / 1000)}:R>${description ? `\n**Description:** ${description}` : ""}`
						))
						.addActionRowComponents((row) => row.addComponents(
							new ButtonBuilder().setCustomId(`drop_join:${created.id}`).setLabel(joinLabel).setStyle(ButtonStyle.Primary)
						))

					// the deferred reply is only visible to the creator, the drop itself has to be public
					await ctx.interaction.editReply(v2ReplyEdit("Drop created.", 0x00b300))
					const message = await ctx.interaction.followUp({ components: [container], flags: MessageFlags.IsComponentsV2 })
					return await user.dropDatabase.update(created.id, { messageId: message.id })
				}
			}
		} catch (error: any) {
			return await ctx.interaction.editReply(v2ReplyEdit(`An error occurred: ${error.message}`))
		}
	})
	.export()

export function getConfirmationComponents(actionId: string): any[] {
	// the button handler parses every argument as JSON
	const id = JSON.stringify(actionId)
	return [
		new ActionRowBuilder<ButtonBuilder>().addComponents(
			new ButtonBuilder().setCustomId(`huge_confirm°${id}`).setLabel("Confirm").setStyle(ButtonStyle.Success),
			new ButtonBuilder().setCustomId(`huge_cancel°${id}`).setLabel("Cancel").setStyle(ButtonStyle.Danger)
		)
	]
}
