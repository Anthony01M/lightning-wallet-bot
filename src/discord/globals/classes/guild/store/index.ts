import { Storage } from "@/globals/storage"

export type GuildStoreProductCategory = "roles" | "message"

export interface GuildStoreProductTier {
	tier: number
	amount?: number
	priceSatoshi: number
	priceUsd: number
}

export interface GuildStoreProduct {
	id: string
	name: string
	description: string
	category: GuildStoreProductCategory
	maxTier: number
	tiers: GuildStoreProductTier[]
}

export class GuildStoreStorage extends Storage<GuildStoreProduct[]> {
	constructor() {
		super("guild/store.json")
	}

	async getProducts(): Promise<GuildStoreProduct[]> {
		return await this.load()
	}

	async getProductById(id: string): Promise<GuildStoreProduct | undefined> {
		const products = await this.getProducts()
		return products.find(prod => prod.id === id)
	}

	async getProductsByCategory(category: GuildStoreProductCategory): Promise<GuildStoreProduct[]> {
		const products = await this.getProducts()
		return products.filter(prod => prod.category === category)
	}

	async getProductTier(id: string, tier: number): Promise<GuildStoreProductTier | undefined> {
		const product = await this.getProductById(id)
		if (!product) return undefined
		return product.tiers.find(productTier => productTier.tier === tier)
	}
}