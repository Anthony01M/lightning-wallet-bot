import Builder from "@/discord/globals/classes/command/guild"

import { MessageFlags } from "discord.js"
import { eq, and, or, desc } from "drizzle-orm"

import db from "@/globals/database"
import { user, guild, userAction, guildAction } from "@/schema"

import { User } from "@/discord/globals/classes/user"
import { Guild } from "@/discord/globals/classes/guild"

export default new Builder()
	.build((builder) => builder
		.setName("suspend")
		.setDescription("Suspend related commands.")
		.addSubcommandGroup((subcommandgroup) => subcommandgroup
			.setName("user")
			.setDescription("Suspend user related commands.")
			.addSubcommand((subcommand) => subcommand
				.setName("add")
				.setDescription("suspend a user from using the bot.")
				.addStringOption((option) => option
					.setName("identification")
					.setDescription("The user's identification, either their Discord ID or their Database ID.")
					.setRequired(true)
					.setAutocomplete(true)
				)
				.addStringOption((option) => option
					.setName("type")
					.setDescription("The type of suspension.")
					.setChoices(
						{ name: "Warn", value: "warn" },
						{ name: "Restrict", value: "restrict" },
						{ name: "Suspend", value: "suspend" },
						{ name: "Terminate", value: "terminate" }
					)
					.setRequired(true)
				)
				.addStringOption((option) => option
					.setName("reason")
					.setDescription("The reason for the suspension.")
					.setRequired(false)
				)
				.addStringOption((option) => option
					.setName("duration")
					.setDescription("The duration of the suspension (e.g., '1h', '7d'). Leave empty for permanent.")
					.setRequired(false)
				)
			)
			.addSubcommand((subcommand) => subcommand
				.setName("remove")
				.setDescription("remove a user's suspension from using the bot.")
				.addStringOption((option) => option
					.setName("identification")
					.setDescription("The user's identification, either their Discord ID or their Database ID.")
					.setRequired(true)
					.setAutocomplete(true)
				)
			)
			.addSubcommand((subcommand) => subcommand
				.setName("list")
				.setDescription("list all suspended users.")
			)
		)
		.addSubcommandGroup((subcommandgroup) => subcommandgroup
			.setName("guild")
			.setDescription("Suspend guild related commands.")
			.addSubcommand((subcommand) => subcommand
				.setName("add")
				.setDescription("suspend a guild from using the bot.")
				.addStringOption((option) => option
					.setName("identification")
					.setDescription("The guild's identification, either its Discord ID or its Database ID.")
					.setRequired(true)
					.setAutocomplete(true)
				)
				.addStringOption((option) => option
					.setName("type")
					.setDescription("The type of suspension.")
					.setChoices(
						{ name: "Warn", value: "warn" },
						{ name: "Restrict", value: "restrict" },
						{ name: "Suspend", value: "suspend" },
						{ name: "Terminate", value: "terminate" }
					)
					.setRequired(true)
				)
				.addStringOption((option) => option
					.setName("reason")
					.setDescription("The reason for the suspension.")
					.setRequired(false)
				)
				.addStringOption((option) => option
					.setName("duration")
					.setDescription("The duration of the suspension (e.g., '1h', '7d'). Leave empty for permanent.")
					.setRequired(false)
				)
			)
			.addSubcommand((subcommand) => subcommand
				.setName("remove")
				.setDescription("remove a guild's suspension from using the bot.")
				.addStringOption((option) => option
					.setName("identification")
					.setDescription("The guild's identification, either its Discord ID or its Database ID.")
					.setRequired(true)
					.setAutocomplete(true)
				)
			)
			.addSubcommand((subcommand) => subcommand
				.setName("list")
				.setDescription("list all suspended guilds.")
			)
		)
	)
	.listen(async (ctx) => {
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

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

			return new Date(Date.now() + ms)
		}

		switch (ctx.interaction.options.getSubcommandGroup(true)) {
			case "user": {
				switch (ctx.interaction.options.getSubcommand(true)) {
					case "add": {
						const identification = ctx.interaction.options.getString("identification", true)
						const type = ctx.interaction.options.getString("type", true)
						const reason = ctx.interaction.options.getString("reason", false)
						const durationStr = ctx.interaction.options.getString("duration", false)

						// Find user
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

						const expiresAt = durationStr ? parseDuration(durationStr) : null

						const adminUser = ctx.classManager.getUser(ctx.interaction.user.id)
						await adminUser.createIfNotExists()
						const adminId = (await adminUser.getId())!

						await db.insert(userAction).values({
							userId: targetUser.id,
							discordId: targetUser.discordId,
							type: type as any,
							reason: reason || undefined,
							expiresAt: expiresAt || undefined,
							adminId
						})

						return await ctx.interaction.editReply({
							content: `✅ Added **${type}** action to user ${targetUser.discordId}${durationStr ? ` (expires <t:${Math.floor(expiresAt!.getTime() / 1000)}:R>)` : ' (permanent)'}.`
						})
					}
					case "remove": {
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
							orderBy: desc(userAction.createdAt),
							limit: 1
						})

						if (!actions.length) {
							return await ctx.interaction.editReply({
								content: "This user has no actions."
							})
						}

						await db.delete(userAction).where(eq(userAction.id, actions[0].id))

						return await ctx.interaction.editReply({
							content: `✅ Removed latest action from user ${targetUser.discordId}.`
						})
					}
					case "list": {
						const allActions = await db.query.userAction.findMany({
							orderBy: desc(userAction.createdAt)
						})

						const activeSuspensions = allActions.filter(a =>
							a.type !== 'warn' && (!a.expiresAt || new Date(a.expiresAt) > new Date())
						)

						if (!activeSuspensions.length) {
							return await ctx.interaction.editReply({
								content: "No suspended users."
							})
						}

						const [page, count, paginatedActions] = await ctx.paginate(
							1,
							'first',
							activeSuspensions.length,
							async (meta) => {
								return activeSuspensions.slice(meta.skip, meta.skip + meta.take)
							},
							10
						)

						return await ctx.interaction.editReply({
							embeds: [
								ctx.Embed()
									.setTitle("Suspended Users")
									.setDescription(`Page ${page} of ${Math.ceil(count / 10)}`)
									.addFields(
										paginatedActions.map(a => ({
											name: `${a.discordId} (${a.type.toUpperCase()})`,
											value: ctx.join(
												`Reason: ${a.reason || "No reason"}`,
												a.expiresAt ? `Expires: <t:${Math.floor(new Date(a.expiresAt).getTime() / 1000)}:R>` : "Permanent"
											)
										}))
									)
							],
							components: count > 10 ? [
								ctx.paginateButtons(page, count, (type) => `suspend_list_user:${type}`, 10)[0]
							] : []
						})
					}
				}
			}
			case "guild": {
				switch (ctx.interaction.options.getSubcommand(true)) {
					case "add": {
						const identification = ctx.interaction.options.getString("identification", true)
						const type = ctx.interaction.options.getString("type", true)
						const reason = ctx.interaction.options.getString("reason", false)
						const durationStr = ctx.interaction.options.getString("duration", false)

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

						const expiresAt = durationStr ? parseDuration(durationStr) : null

						const adminUser2 = ctx.classManager.getUser(ctx.interaction.user.id)
						await adminUser2.createIfNotExists()
						const adminId2 = (await adminUser2.getId())!

						await db.insert(guildAction).values({
							guildId: targetGuild.id,
							discordId: targetGuild.discordId,
							type: type as any,
							reason: reason || undefined,
							expiresAt: expiresAt || undefined,
							adminId: adminId2
						})

						return await ctx.interaction.editReply({
							content: `✅ Added **${type}** action to guild ${targetGuild.discordId}${durationStr ? ` (expires <t:${Math.floor(expiresAt!.getTime() / 1000)}:R>)` : ' (permanent)'}.`
						})
					}
					case "remove": {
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
							orderBy: desc(guildAction.createdAt),
							limit: 1
						})

						if (!actions.length) {
							return await ctx.interaction.editReply({
								content: "This guild has no actions."
							})
						}

						await db.delete(guildAction).where(eq(guildAction.id, actions[0].id))

						return await ctx.interaction.editReply({
							content: `✅ Removed latest action from guild ${targetGuild.discordId}.`
						})
					}
					case "list": {
						const allActions = await db.query.guildAction.findMany({
							orderBy: desc(guildAction.createdAt)
						})

						const activeSuspensions = allActions.filter(a =>
							a.type !== 'warn' && (!a.expiresAt || new Date(a.expiresAt) > new Date())
						)

						if (!activeSuspensions.length) {
							return await ctx.interaction.editReply({
								content: "No suspended guilds."
							})
						}

						const [page, count, paginatedActions] = await ctx.paginate(
							1,
							'first',
							activeSuspensions.length,
							async (meta) => {
								return activeSuspensions.slice(meta.skip, meta.skip + meta.take)
							},
							10
						)

						return await ctx.interaction.editReply({
							embeds: [
								ctx.Embed()
									.setTitle("Suspended Guilds")
									.setDescription(`Page ${page} of ${Math.ceil(count / 10)}`)
									.addFields(
										paginatedActions.map(a => ({
											name: `${a.discordId} (${a.type.toUpperCase()})`,
											value: ctx.join(
												`Reason: ${a.reason || "No reason"}`,
												a.expiresAt ? `Expires: <t:${Math.floor(new Date(a.expiresAt).getTime() / 1000)}:R>` : "Permanent"
											)
										}))
									)
							],
							components: count > 10 ? [
								ctx.paginateButtons(page, count, (type) => `suspend_list_guild:${type}`, 10)[0]
							] : []
						})
					}
				}
			}
		}
	})
	.listenAutocomplete(async (ctx) => {
		const search = ctx.interaction.options.getFocused(true).value?.toString() ?? ''

		switch (ctx.interaction.options.getSubcommandGroup(true)) {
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