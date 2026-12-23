import { eq, sum, and } from "drizzle-orm"

import database from "@/globals/database"

export class UserDepositDatabase {
	async getMany(userId: number) {
		return await database.query.userDeposit.findMany({
			where: eq(database.schema.userDeposit.userId, userId)
		})
	}

	async create(values: typeof database.schema.userDeposit.$inferInsert) {
		await database.insert(database.schema.userDeposit).values(values)
	}

	async getTotalsByUser(userId: number) {
		return await database.select({
			currency: database.schema.userDeposit.currency,
			total: sum(database.schema.userDeposit.amount)
		})
			.from(database.schema.userDeposit)
			.where(and(
				eq(database.schema.userDeposit.userId, userId),
				eq(database.schema.userDeposit.status, 'completed')
			))
			.groupBy(database.schema.userDeposit.currency)
	}
}