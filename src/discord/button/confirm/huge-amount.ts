import Builder from "@/discord/globals/classes/button"

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize } from "discord.js"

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

async function hasEnoughBalance(user: any, currency: string, amount: number): Promise<boolean> {
	const balances = await user.getBalances()
	const entry = balances.find((b: any) => b.currency === currency)
	if (currency === 'satoshi') return BigInt(entry?.amount || '0') >= BigInt(amount)
	return parseFloat(entry?.amount || '0') >= amount
}

async function deductBalance(user: any, dbUserId: number, currency: string, amount: number) {
	const balances = await user.getBalances()
	const entry = balances.find((b: any) => b.currency === currency)
	if (currency === 'satoshi') {
		await user.balanceDatabase.setAmount(dbUserId, 'satoshi', (BigInt(entry?.amount || '0') - BigInt(amount)).toString())
	} else {
		await user.balanceDatabase.setAmount(dbUserId, 'usd', (parseFloat(entry?.amount || '0') - amount).toFixed(8))
	}
}

async function creditBalance(user: any, dbUserId: number, currency: string, amount: number) {
	const balances = await user.getBalances()
	const entry = balances.find((b: any) => b.currency === currency)
	if (currency === 'satoshi') {
		await user.balanceDatabase.setAmount(dbUserId, 'satoshi', (BigInt(entry?.amount || '0') + BigInt(amount)).toString())
	} else {
		await user.balanceDatabase.setAmount(dbUserId, 'usd', (parseFloat(entry?.amount || '0') + amount).toFixed(8))
	}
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
			switch (pending.action) {
				case "tip": {
					const { recipientDiscordId } = pending.params
					const sender = ctx.classManager.getUser(pending.userId)
					await sender.createIfNotExists()
					const senderId = (await sender.getId())!
					const recipient = ctx.classManager.getUser(recipientDiscordId)
					await recipient.createIfNotExists()
					const recipientId = (await recipient.getId())!

					if (!await hasEnoughBalance(sender, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await deductBalance(sender, senderId, pending.currency, pending.amount)
					await creditBalance(recipient, recipientId, pending.currency, pending.amount)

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

					if (!await hasEnoughBalance(user, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await deductBalance(user, dbUserId, pending.currency, pending.amount)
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

					if (!await hasEnoughBalance(user, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await deductBalance(user, dbUserId, pending.currency, pending.amount)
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

					if (!await hasEnoughBalance(user, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await deductBalance(user, dbUserId, pending.currency, pending.amount)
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
					const { durationStr, maxRedemptions } = pending.params
					const user = ctx.classManager.getUser(pending.userId)
					await user.createIfNotExists()
					const dbUserId = (await user.getId())!

					if (!await hasEnoughBalance(user, pending.currency, pending.amount)) return await ctx.interaction.editReply(v2ReplyEdit("Insufficient balance."))

					await deductBalance(user, dbUserId, pending.currency, pending.amount)

					function generateCode(): string { return Math.random().toString(36).substring(2, 12).toUpperCase() }
					let code = generateCode()
					for (let i = 0; i < 5; i++) { const existing = await user.codeDatabase.findByCode(code); if (!existing) break; code = generateCode() }

					let expiresAt = durationStr ? parseDuration(durationStr) : null
					if (!expiresAt) expiresAt = new Date(Date.now() + 10 * 60 * 1000)
					const minMs = 10 * 60 * 1000, maxMs = 30 * 24 * 60 * 60 * 1000
					if (expiresAt.getTime() - Date.now() < minMs || expiresAt.getTime() - Date.now() > maxMs) expiresAt = new Date(Date.now() + 10 * 60 * 1000)

					await user.codeDatabase.createGeneration({ creatorId: dbUserId, code, currency: pending.currency as any, amount: pending.amount.toString(), maxRedemptions: maxRedemptions || 1, expiresAt })

					const container = new ContainerBuilder()
						.setAccentColor(0x00b300)
						.addTextDisplayComponents((td) => td.setContent("## 🎟️ Code Generated"))
						.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
						.addTextDisplayComponents((td) => td.setContent(
							`**Code:** \`${code}\`\n**Amount:** ${pending.amount} ${pending.currency.toUpperCase()}\n**Max Uses:** ${maxRedemptions || 1}\n**Expires:** <t:${Math.floor(expiresAt.getTime() / 1000)}:f>`
						))

					return await ctx.interaction.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
				}
				case "drop_confirm": {
					return await ctx.interaction.editReply(v2ReplyEdit("Please run the command again to create the drop."))
				}
			}
		} catch (error: any) {
			return await ctx.interaction.editReply(v2ReplyEdit(`An error occurred: ${error.message}`))
		}
	})
	.export()

export function getConfirmationComponents(actionId: string): any[] {
	return [
		new ActionRowBuilder<ButtonBuilder>().addComponents(
			new ButtonBuilder().setCustomId(`huge_confirm°${actionId}`).setLabel("Confirm").setStyle(ButtonStyle.Success),
			new ButtonBuilder().setCustomId(`huge_cancel°${actionId}`).setLabel("Cancel").setStyle(ButtonStyle.Danger)
		)
	]
}
