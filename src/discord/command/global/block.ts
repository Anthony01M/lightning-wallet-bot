import Builder from "@/discord/globals/classes/command/global"

import { MessageFlags } from "discord.js"

import { Cooldown } from "@/globals/classes/cooldown"

const COOLDOWN_MS = 5000

export default new Builder()
	.build((builder) => builder
		.setName("block")
		.setDescription("Block related commands.")
		.addSubcommand((subcommand) => subcommand
			.setName("add")
			.setDescription("add a user to your block list.")
			.addUserOption((option) => option
				.setName("user")
				.setDescription("The user to block.")
				.setRequired(true)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("remove")
			.setDescription("remove a user from your block list.")
			.addStringOption((option) => option
				.setName("user")
				.setDescription("The user to unblock.")
				.setRequired(true)
				.setAutocomplete(true)
			)
		)
		.addSubcommand((subcommand) => subcommand
			.setName("list")
			.setDescription("view your block list.")
		)
	)
	.listen(async (ctx) => {
		const userId = ctx.interaction.user.id
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const user = ctx.classManager.getUser(userId)
		if (await user.isRestricted()) {
			return await ctx.interaction.editReply({
				content: "Your account is restricted, suspended, or terminated. You cannot use this command."
			})
		}

		switch (ctx.interaction.options.getSubcommand(true)) {
			case "add": {
				const cooldown = new Cooldown(userId, 'block_add')
				if (await cooldown.isActive()) {
					return await ctx.interaction.editReply({
						content: "You are on cooldown. Please wait 5 seconds before blocking another user."
					})
				}

				const targetUser = ctx.interaction.options.getUser("user", true)
				const targetUserId = targetUser.id

				if (targetUserId === userId) {
					return await ctx.interaction.editReply({
						content: "You cannot block yourself."
					})
				}

				const _bu = ctx.classManager.getUser(userId)
				const _bd = ctx.classManager.getUser(targetUserId)
				await Promise.all([_bu.createIfNotExists(), _bd.createIfNotExists()])
				const blockerUserId = (await _bu.getId())!
				const blockedUserId = (await _bd.getId())!

				const isBlocked = await _bu.blockedDatabase.isBlocked(blockerUserId, blockedUserId)

				if (isBlocked) {
					return await ctx.interaction.editReply({
						content: `You have already blocked ${targetUser.username}#${targetUser.discriminator}.`
					})
				}

				await _bu.blockedDatabase.createBlock(blockerUserId, blockedUserId, targetUserId)

				await cooldown.set(COOLDOWN_MS)

				return await ctx.interaction.editReply({
					content: `You have blocked ${targetUser.username}#${targetUser.discriminator}.`
				})
			}
			case "remove": {
				if (await new Cooldown(userId, 'block_remove').isActive()) {
					return await ctx.interaction.editReply({
						content: "You are on cooldown. Please wait 5 seconds before unblocking another user."
					})
				}

				const targetUserId = ctx.interaction.options.getString("user", true)
				const _bu2 = ctx.classManager.getUser(userId)
				await _bu2.createIfNotExists()
				const blockerUserId = (await _bu2.getId())!

				const deleted = await _bu2.blockedDatabase.deleteBlock(blockerUserId, targetUserId)

				if (!deleted.length) {
					return await ctx.interaction.editReply({
						content: "You don't have this user in your block list."
					})
				}

				await new Cooldown(userId, 'block_remove').set(COOLDOWN_MS)

				return await ctx.interaction.editReply({
					content: `You have unblocked the user.`
				})
			}
			case "list": {
				if (await new Cooldown(userId, 'block_list').isActive()) {
					return await ctx.interaction.editReply({
						content: "You are on cooldown. Please wait 5 seconds before viewing your block list again."
					})
				}

				const _bu3 = ctx.classManager.getUser(userId)
				await _bu3.createIfNotExists()
				const blockerUserId = (await _bu3.getId())!

				const count = await _bu3.blockedDatabase.getMany(blockerUserId).then(r => r.length)

				const [page, , paginatedBlocks] = await ctx.paginate(
					1,
					'first',
					count,
					async (meta) => {
						const blocks = await _bu3.blockedDatabase.getMany(blockerUserId)
						return blocks.slice(meta.skip, meta.skip + meta.take)
					},
					10
				)

				await new Cooldown(userId, 'block_list').set(COOLDOWN_MS)

				if (!paginatedBlocks.length) {
					return await ctx.interaction.editReply({
						embeds: [
							ctx.Embed()
								.setTitle("Block List")
								.setDescription("You haven't blocked anyone yet.")
						]
					})
				}

				return await ctx.interaction.editReply({
					embeds: [
						ctx.Embed()
							.setTitle("Block List")
							.setDescription(`Page ${page} of ${Math.ceil(count / 10)}`)
							.addFields(
								paginatedBlocks.map((block) => ({
									name: `User ID: ${block.blockedDiscordId}`,
									value: `Blocked on <t:${Math.floor(new Date(block.createdAt).getTime() / 1000)}:f>`
								}))
							)
					],
					components: page <= Math.ceil(count / 10) && count > 10 ? [
						ctx.paginateButtons(page, count, (type) => `block_list:${type}`, 10)[0]
					] : []
				})
			}
		}
	})
	.listenAutocomplete(async (ctx) => {
		const search = ctx.interaction.options.getFocused(true).value?.toString() ?? '',
			userId = ctx.interaction.user.id

		const _bu4 = ctx.classManager.getUser(userId)
		await _bu4.createIfNotExists()
		const blockerUserId = (await _bu4.getId())!
		const blocked = await _bu4.blockedDatabase.getMany(blockerUserId)

		const results = blocked
			.filter((b) => b.blockedDiscordId?.includes(search) || false)
			.slice(0, 25)
			.map((b) => ({
				name: `User ID: ${b.blockedDiscordId}`,
				value: b.blockedDiscordId || ''
			}))

		return await ctx.interaction.respond(results)
	})