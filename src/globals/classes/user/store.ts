import { Storage } from "@/globals/storage"

export type UserStoreProductCategory =
	| "withdrawal_limit"
	| "cooldown"
	| "friends"
	| "code_redemption"
	| "tip"
	| "block"

export type UserStoreProductCurrency = "satoshi" | "usdt" | "usdc"

export interface UserStoreProductTier {
	tier: number
	cap?: number
	priceSatoshi?: number
	priceUsd?: number
	time?: number
}

export interface UserStoreProduct {
	id: string
	name: string
	description: string
	category: UserStoreProductCategory
	currency?: UserStoreProductCurrency
	maxTier: number
	tiers: UserStoreProductTier[]
}

export class UserStoreStorage extends Storage<UserStoreProduct[]> {
	constructor() {
		super("user/store.json")
	}

	async getProducts(): Promise<UserStoreProduct[]> {
		return await this.load()
	}

	async getProductById(id: string): Promise<UserStoreProduct | undefined> {
		const products = await this.getProducts()
		return products.find(prod => prod.id === id)
	}

	async getProductsByCategory(category: UserStoreProductCategory): Promise<UserStoreProduct[]> {
		const products = await this.getProducts()
		return products.filter(prod => prod.category === category)
	}

	async getProductsByCurrency(currency: UserStoreProductCurrency): Promise<UserStoreProduct[]> {
		const products = await this.getProducts()
		return products.filter(prod => prod.currency === currency)
	}

	async getProductTier(id: string, tier: number): Promise<UserStoreProductTier | undefined> {
		const product = await this.getProductById(id)
		if (!product) return undefined
		return product.tiers.find(productTier => productTier.tier === tier)
	}
}