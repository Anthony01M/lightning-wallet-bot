import Builder from "@/discord/globals/classes/command/global"

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize } from "discord.js"

import blink, { fromUnits, toUnits } from "@/globals/classes/blink"
import { Cooldown } from "@/globals/classes/cooldown"

export default new Builder()
	.build((builder) => builder
		.setName("deposit")
		.setDescription("Deposit related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("satoshi")
			.setDescription("deposit a specific amount of Satoshi to your wallet.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of Satoshi you want to deposit.")
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(1000000)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("usd")
			.setDescription("deposit a specific amount of USD to your wallet.")
			.addNumberOption((option) => option
				.setName("amount")
				.setDescription("The amount of USD you want to deposit.")
				.setRequired(true)
				.setMinValue(0.01)
				.setMaxValue(1000)
			)
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id,
			currency = ctx.interaction.options.getSubcommand(true),
			blinkCurrency = currency === 'satoshi' ? 'satoshi' as const : 'usd' as const,
			units = toUnits(blinkCurrency, ctx.interaction.options.getNumber("amount", true)),
			amount = fromUnits(blinkCurrency, units)

		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("Your account is restricted, suspended, or terminated. You cannot use this command.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		if (await new Cooldown(userId, 'deposit').isActive()) {
			return await ctx.interaction.editReply({
				components: [ctx.Text("You are on cooldown. Please wait before creating another deposit.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}

		await user.createIfNotExists()
		const dbUserId = (await user.getId())!

		try {
			const invoice = await blink.createInvoice(blinkCurrency, units, {
				memo: `LNWallet Deposit: ${amount} ${currency.toUpperCase()}`,
				expiresIn: 10
			})

			await user.depositDatabase.create({
				userId: dbUserId,
				currency: blinkCurrency,
				amount: amount.toString(),
				status: 'pending',
				lightningInvoice: invoice.paymentRequest,
				externalTransactionId: invoice.paymentHash,
				expiresAt: new Date(Date.now() + 600000)
			})

			await new Cooldown(userId, 'deposit').set(30000)

			const container = new ContainerBuilder()
				.setAccentColor(0x00b300)
				.addTextDisplayComponents(
					(td) => td.setContent(`## ⚡ Deposit Invoice\nPay this Lightning invoice to deposit **${amount} ${currency.toUpperCase()}** into your wallet.`)
				)
				.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
				.addTextDisplayComponents(
					(td) => td.setContent(`**Amount:** ${amount} ${currency.toUpperCase()}\n**Expires:** <t:${Math.floor((Date.now() + 600000) / 1000)}:R>`)
				)
				.addSeparatorComponents((s) => s.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
				.addTextDisplayComponents(
					(td) => td.setContent(`**Payment Request:**\n\`\`\`${invoice.paymentRequest}\`\`\``)
				)
				.addActionRowComponents(
					(row) => row.addComponents(
						new ButtonBuilder()
							.setStyle(ButtonStyle.Link)
							.setLabel("Open Direct Message")
							.setURL(`https://discord.com/channels/@me/${ctx.client.application.id}`)
					)
				)

			return await ctx.interaction.editReply({
				components: [container],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		} catch (error: any) {
			ctx.logger().text(`Blink API error for deposit: ${error.message}`).error()
			return await ctx.interaction.editReply({
				components: [ctx.Text("Failed to create deposit invoice. Please try again later.")],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
			})
		}
	})
