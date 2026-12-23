import { and, desc, eq } from "drizzle-orm"

import database from "@/globals/database"

export class UserWalletDatabase {
	async getMany(userId: number) {
		return await database.query.userWallet.findMany({
			where: eq(database.schema.userWallet.userId, userId)
		})
	}

	async get(userId: number, provider: string) {
		return await database.query.userWallet.findFirst({
			where: and(
				eq(database.schema.userWallet.userId, userId),
				eq(database.schema.userWallet.provider, provider as any)
			)
		})
	}

	async create(values: typeof database.schema.userWallet.$inferInsert) {
		await database.insert(database.schema.userWallet).values(values)
	}

	async getAddress(userId: number, currency: "satoshi" | "usd"): Promise<string | null> {
		const { userWallet, userWalletCurrency } = database.schema,
			[row] = await database.select({ address: userWalletCurrency.walletAddress })
				.from(userWalletCurrency)
				.innerJoin(userWallet, eq(userWallet.id, userWalletCurrency.walletId))
				.where(and(
					eq(userWallet.userId, userId),
					eq(userWallet.provider, 'blink_wallet'),
					eq(userWalletCurrency.currency, currency)
				))
				.orderBy(desc(userWalletCurrency.id))
				.limit(1)
		return row?.address ?? null
	}

	async setAddress(userId: number, address: string) {
		const { userWallet, userWalletCurrency } = database.schema,
			wallet = await this.get(userId, 'blink_wallet')
				?? (await database.insert(userWallet).values({ userId, provider: 'blink_wallet' }).returning())[0]
		await database.delete(userWalletCurrency).where(eq(userWalletCurrency.walletId, wallet.id))
		await database.insert(userWalletCurrency).values([
			{ walletId: wallet.id, currency: 'satoshi', walletAddress: address },
			{ walletId: wallet.id, currency: 'usd', walletAddress: address }
		])
	}
}
