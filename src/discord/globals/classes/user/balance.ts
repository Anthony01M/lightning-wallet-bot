import { and, eq } from "drizzle-orm"

import database from "@/globals/database"

export class UserBalanceDatabase {
	async getMany(userId: number) {
		return await database.query.userBalance.findMany({
			where: eq(database.schema.userBalance.userId, userId)
		})
	}

	async get(userId: number, currency: string) {
		return await database.query.userBalance.findFirst({
			where: and(
				eq(database.schema.userBalance.userId, userId),
				eq(database.schema.userBalance.currency, currency as any)
			)
		})
	}

	async setAmount(userId: number, currency: string, amount: string) {
		const existing = await this.get(userId, currency)
		if (existing) {
			await database.update(database.schema.userBalance)
				.set({ amount })
				.where(and(
					eq(database.schema.userBalance.userId, userId),
					eq(database.schema.userBalance.currency, currency as any)
				))
			return
		}
		await database.insert(database.schema.userBalance).values({ userId, currency: currency as any, amount })
	}
}