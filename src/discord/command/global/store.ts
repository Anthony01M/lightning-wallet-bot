import Builder from "@/discord/globals/classes/command/global"

import { MessageFlags } from "discord.js"

import { GuildStoreProduct, GuildStoreProductTier, GuildStoreStorage } from "@/discord/globals/classes/guild/store"
import { UserStoreProduct, UserStoreProductTier, UserStoreStorage } from "@/discord/globals/classes/user/store"

const userStore = new UserStoreStorage()
const guildStore = new GuildStoreStorage()

export default new Builder()
	.build((builder) => builder
		.setName("store")
		.setDescription("General store, where you can purchase products.")
	)
	.listen(async (ctx) => {
		const guild = ctx.interaction.guild
		await ctx.interaction.deferReply({ flags: MessageFlags.Ephemeral })

		const [userProducts, guildProducts] = await Promise.all([
			userStore.getProducts(),
			guild ? guildStore.getProducts() : Promise.resolve([] as GuildStoreProduct[])
		])

		return await ctx.interaction.editReply({
			embeds: [
				ctx.Embed()
					.setTitle("Store Products")
					.setDescription(guild
						? "User and guild products available for purchase."
						: "User products available for purchase. Guild products are only available inside a server.")
					.addFields([
						...userProducts.map((product) => ({
							name: `User: ${product.name}`,
							value: formatUserProduct(product)
						})),
						...guildProducts.map((product) => ({
							name: `Guild: ${product.name}`,
							value: formatGuildProduct(product)
						}))
					])
			]
		})
	})

function formatUserProduct(product: UserStoreProduct): string {
	const firstTier = product.tiers[0],
		lastTier = product.tiers[product.tiers.length - 1]
	return [
		product.description,
		`Category: ${product.category}`,
		product.currency ? `Currency: ${product.currency.toUpperCase()}` : null,
		`Max Tier: ${product.maxTier}`,
		`Tier 1: ${formatUserTier(firstTier)}`,
		firstTier.tier === lastTier.tier ? null : `Tier ${lastTier.tier}: ${formatUserTier(lastTier)}`
	].filter(Boolean).join("\n")
}

function formatGuildProduct(product: GuildStoreProduct): string {
	const firstTier = product.tiers[0],
		lastTier = product.tiers[product.tiers.length - 1]
	return [
		product.description,
		`Category: ${product.category}`,
		`Max Tier: ${product.maxTier}`,
		`Tier 1: ${formatGuildTier(firstTier)}`,
		firstTier.tier === lastTier.tier ? null : `Tier ${lastTier.tier}: ${formatGuildTier(lastTier)}`
	].filter(Boolean).join("\n")
}

function formatUserTier(tier: UserStoreProductTier): string {
	return [
		tier.cap !== undefined ? `Cap ${tier.cap}` : null,
		tier.time !== undefined ? `Time ${tier.time}` : null,
		tier.priceSatoshi !== undefined ? `${tier.priceSatoshi} sat` : null,
		tier.priceUsd !== undefined ? `$${tier.priceUsd}` : null
	].filter(Boolean).join(" | ")
}

function formatGuildTier(tier: GuildStoreProductTier): string {
	return [
		tier.amount !== undefined ? `Amount ${tier.amount}` : null,
		`${tier.priceSatoshi} sat`,
		`$${tier.priceUsd}`
	].filter(Boolean).join(" | ")
}