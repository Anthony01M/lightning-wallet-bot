import { eq, sum, and, gt, inArray, sql } from "drizzle-orm"

import database from "@/globals/database"

export class UserWithdrawDatabase {
	async getMany(userId: number) {
		return await database.query.userWithdraw.findMany({
			where: eq(database.schema.userWithdraw.userId, userId)
		})
	}

	async create(values: typeof database.schema.userWithdraw.$inferInsert) {
		const [row] = await database.insert(database.schema.userWithdraw).values(values).returning()
		return row
	}

	async setStatus(id: number, status: "completed" | "failed" | "cancelled") {
		await database.update(database.schema.userWithdraw)
			.set({ status, completedAt: status === 'completed' ? new Date() : null })
			.where(eq(database.schema.userWithdraw.id, id))
	}

	/** Everything withdrawn, or still being withdrawn, in the last 24 hours. */
	async getDailyTotal(userId: number, currency: "satoshi" | "usd"): Promise<number> {
		const { userWithdraw } = database.schema,
			[row] = await database.select({ total: sum(userWithdraw.amount) })
				.from(userWithdraw)
				.where(and(
					eq(userWithdraw.userId, userId),
					eq(userWithdraw.currency, currency),
					inArray(userWithdraw.status, ['pending', 'completed']),
					gt(userWithdraw.requestedAt, sql`now() - interval '1 day'`)
				))
		return Number(row?.total ?? 0)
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