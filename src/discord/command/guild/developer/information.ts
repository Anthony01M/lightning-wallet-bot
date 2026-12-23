import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags } from "discord.js"
import { eq, or } from "drizzle-orm"

import db from "@/globals/database"
import { user, guild, userAction, guildAction } from "@/schema"

export default new Builder()
	.build((builder) => builder
		.setName("information")
		.setDescription("Information related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("user")
			.setDescription("Get information about a user.")
			.addStringOption((option) => option
				.setName("identification")
				.setDescription("The user's identification, either their Discord ID or their Database ID.")
				.setRequired(true)
				.setAutocomplete(true)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("guild")
			.setDescription("Get information about a guild.")
			.addStringOption((option) => option
				.setName("identification")
				.setDescription("The guild's identification, either its Discord ID or its Database ID.")
				.setRequired(true)
				.setAutocomplete(true)
			)
		)
	)
	.listen(async (ctx) => {
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		switch (ctx.interaction.options.getSubcommand(true)) {
			case "user": {
				const identification = ctx.interaction.options.getString("identification", true)

				const targetUser = await db.query.user.findFirst({
					where: or(
						eq(user.discordId, identification),
						eq(user.id, isNaN(parseInt(identification)) ? -1 : parseInt(identification))
					)
				})

				if (!targetUser) {
					return await ctx.interaction.editReply({
						content: "User not found."
					})
				}

				const actions = await db.query.userAction.findMany({
					where: eq(userAction.userId, targetUser.id),
					orderBy: (table) => table.createdAt
				})

				const currentAction = actions[actions.length - 1]
				const status = currentAction && (!currentAction.expiresAt || new Date(currentAction.expiresAt) > new Date())
					? currentAction.type
					: "clean"

				return await ctx.interaction.editReply({
					embeds: [
						ctx.Embed()
							.setTitle("User Information")
							.addFields([
								{ name: "Database ID", value: targetUser.id.toString() },
								{ name: "Discord ID", value: targetUser.discordId },
								{ name: "Status", value: status.toUpperCase() },
								{ name: "Registered At", value: `<t:${Math.floor(new Date(targetUser.registeredAt).getTime() / 1000)}:f>` },
								{ name: "Total Actions", value: actions.length.toString() },
								...(currentAction ? [
									{ name: "Latest Action", value: currentAction.type },
									{ name: "Reason", value: currentAction.reason || "No reason provided" },
									{ name: "Action Date", value: `<t:${Math.floor(new Date(currentAction.createdAt).getTime() / 1000)}:f>` },
									...(currentAction.expiresAt ? [{ name: "Expires", value: `<t:${Math.floor(new Date(currentAction.expiresAt).getTime() / 1000)}:f>` }] : [])
								] : [])
							])
					]
				})
			}
			case "guild": {
				const identification = ctx.interaction.options.getString("identification", true)

				const targetGuild = await db.query.guild.findFirst({
					where: or(
						eq(guild.discordId, identification),
						eq(guild.id, isNaN(parseInt(identification)) ? -1 : parseInt(identification))
					)
				})

				if (!targetGuild) {
					return await ctx.interaction.editReply({
						content: "Guild not found."
					})
				}

				const actions = await db.query.guildAction.findMany({
					where: eq(guildAction.guildId, targetGuild.id),
					orderBy: (table) => table.createdAt
				})

				const currentAction = actions[actions.length - 1]
				const status = currentAction && (!currentAction.expiresAt || new Date(currentAction.expiresAt) > new Date())
					? currentAction.type
					: "clean"

				return await ctx.interaction.editReply({
					embeds: [
						ctx.Embed()
							.setTitle("Guild Information")
							.addFields([
								{ name: "Database ID", value: targetGuild.id.toString() },
								{ name: "Discord ID", value: targetGuild.discordId },
								{ name: "Status", value: status.toUpperCase() },
								{ name: "Created At", value: `<t:${Math.floor(new Date(targetGuild.createdAt).getTime() / 1000)}:f>` },
								{ name: "Total Actions", value: actions.length.toString() },
								...(currentAction ? [
									{ name: "Latest Action", value: currentAction.type },
									{ name: "Reason", value: currentAction.reason || "No reason provided" },
									{ name: "Action Date", value: `<t:${Math.floor(new Date(currentAction.createdAt).getTime() / 1000)}:f>` },
									...(currentAction.expiresAt ? [{ name: "Expires", value: `<t:${Math.floor(new Date(currentAction.expiresAt).getTime() / 1000)}:f>` }] : [])
								] : [])
							])
					]
				})
			}
		}
	})
	.listenAutocomplete(async (ctx) => {
		const search = ctx.interaction.options.getFocused(true).value?.toString() ?? ''

		switch (ctx.interaction.options.getSubcommand(true)) {
			case "user": {
				const users = await db.query.user.findMany().then(results => 
					results.filter(u => u.discordId.includes(search) || u.id.toString().includes(search)).slice(0, 25)
				)

				return await ctx.interaction.respond(
					users.map(u => ({
						name: `ID: ${u.id} | Discord: ${u.discordId}`,
						value: u.discordId
					}))
				)
			}
			case "guild": {
				const guilds = await db.query.guild.findMany().then(results =>
					results.filter(g => g.discordId.includes(search) || g.id.toString().includes(search)).slice(0, 25)
				)

				return await ctx.interaction.respond(
					guilds.map(g => ({
						name: `ID: ${g.id} | Discord: ${g.discordId}`,
						value: g.discordId
					}))
				)
			}
		}
	})