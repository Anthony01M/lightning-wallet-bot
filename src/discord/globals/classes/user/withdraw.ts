import { eq, sum, and } from "drizzle-orm"

import database from "@/globals/database"

export class UserWithdrawDatabase {
	async getMany(userId: number) {
		return await database.query.userWithdraw.findMany({
			where: eq(database.schema.userWithdraw.userId, userId)
		})
	}

	async create(values: typeof database.schema.userWithdraw.$inferInsert) {
		await database.insert(database.schema.userWithdraw).values(values)
	}

	async getTotalsByUser(userId: number) {
		return await database.select({
			currency: database.schema.userWithdraw.currency,
			total: sum(database.schema.userWithdraw.amount)
		})
			.from(database.schema.userWithdraw)
			.where(and(
				eq(database.schema.userWithdraw.userId, userId),
				eq(database.schema.userWithdraw.status, 'completed')
			))
			.groupBy(database.schema.userWithdraw.currency)
	}
}