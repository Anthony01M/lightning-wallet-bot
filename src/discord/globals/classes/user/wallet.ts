import { and, eq } from "drizzle-orm"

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
}