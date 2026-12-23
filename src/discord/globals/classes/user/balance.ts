import { and, eq, gte, sql } from "drizzle-orm"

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

	/** Returns false, without changing anything, when the balance is too low. */
	async deduct(userId: number, currency: string, amount: number): Promise<boolean> {
		const { userBalance } = database.schema,
			value = sql`${amount}::numeric(20, 8)`,
			rows = await database.update(userBalance)
				.set({ amount: sql`${userBalance.amount} - ${value}` })
				.where(and(
					eq(userBalance.userId, userId),
					eq(userBalance.currency, currency as any),
					gte(userBalance.amount, value)
				))
				.returning({ id: userBalance.id })
		return rows.length > 0
	}

	// a single statement, as nothing else can then run between the update and the insert
	async credit(userId: number, currency: string, amount: number | string): Promise<void> {
		const { userBalance } = database.schema,
			value = sql`${amount}::numeric(20, 8)`
		await database.execute(sql`
			WITH updated AS (
				UPDATE ${userBalance} SET "amount" = ${userBalance.amount} + ${value}
				WHERE ${userBalance.userId} = ${userId} AND ${userBalance.currency} = ${currency}::currency
				RETURNING "id"
			)
			INSERT INTO ${userBalance} ("user_id", "currency", "amount")
			SELECT ${userId}::integer, ${currency}::currency, ${value}
			WHERE NOT EXISTS (SELECT 1 FROM updated)
		`)
	}
}