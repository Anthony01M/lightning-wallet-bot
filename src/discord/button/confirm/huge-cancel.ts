import Builder from "@/discord/globals/classes/button"

import { MessageFlags, ContainerBuilder } from "discord.js"

import { getPendingAction, deletePendingAction } from "@/discord/button/confirm/huge-amount"

export default new Builder()
	.setName("huge_cancel")
	.listen(async (ctx, actionId: string) => {
		const pending = getPendingAction(actionId)
		if (!pending) {
			const c = new ContainerBuilder().addTextDisplayComponents((td) => td.setContent("This confirmation has expired or already been processed."))
			return await ctx.interaction.reply({ components: [c], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
		}
		if (pending.userId !== ctx.interaction.user.id) {
			const c = new ContainerBuilder().addTextDisplayComponents((td) => td.setContent("This confirmation is not for you."))
			return await ctx.interaction.reply({ components: [c], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
		}

		deletePendingAction(actionId)
		const c = new ContainerBuilder().setAccentColor(0xff0000).addTextDisplayComponents((td) => td.setContent("## ❌ Cancelled\nAction cancelled."))
		return await ctx.interaction.reply({ components: [c], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral })
	})
	.export()
