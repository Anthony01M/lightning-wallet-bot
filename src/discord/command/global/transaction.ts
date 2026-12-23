import Builder from "@/discord/globals/classes/command/user"

import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from "discord.js"

import { User } from "@/discord/globals/classes/user"

type TransactionType = 'deposit' | 'withdraw'
type CurrencyFilter = 'satoshi' | 'usd' | 'overview'

export default new Builder()
	.build((builder) => builder
		.setName("transaction")
		.setDescription("View your transaction history.")
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				content: "Your account is restricted, suspended, or terminated. You cannot view transactions."
			})
		}

		const _u = ctx.classManager.getUser(userId)
		await _u.createIfNotExists()
		const dbUserId = (await _u.getId())!

		const [deposits, withdraws] = await Promise.all([
			_u.depositDatabase.getTotalsByUser(dbUserId),
			_u.withdrawDatabase.getTotalsByUser(dbUserId)
		])

		const overviewEmbed = ctx.Embed()
			.setTitle(`Your Transactions — Overview`)
			.addFields(
				['satoshi', 'usd'].map((currency) => ({
					name: currency.toUpperCase(),
					value: ctx.join(
						`Withdrawn: ${withdraws.find(w => w.currency === currency)?.total || '0'}`,
						`Deposited: ${deposits.find(d => d.currency === currency)?.total || '0'}`
					)
				}))
			)

		const componentsOverview = new ActionRowBuilder<ButtonBuilder>()
			.addComponents(
				new ButtonBuilder()
					.setCustomId("transaction:overview")
					.setLabel("Overview")
					.setStyle(ButtonStyle.Primary)
					.setDisabled(true),
				new ButtonBuilder()
					.setCustomId("transaction:satoshi")
					.setLabel("Satoshi")
					.setStyle(ButtonStyle.Secondary),
				new ButtonBuilder()
					.setCustomId("transaction:usd")
					.setLabel("USD")
					.setStyle(ButtonStyle.Secondary)
			)

		return await ctx.interaction.editReply({
			embeds: [overviewEmbed],
			components: [componentsOverview]
		})
	})