import { eq, sum, and, gt, isNotNull, sql } from "drizzle-orm"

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

	/** Deposits that may still be paid. Older ones have no payment hash, their USD invoices asked for the wrong amount. */
	async getOpen() {
		const { userDeposit, user } = database.schema
		return await database.select({
			id: userDeposit.id,
			amount: userDeposit.amount,
			currency: userDeposit.currency,
			paymentHash: userDeposit.externalTransactionId,
			discordId: user.discordId
		})
			.from(userDeposit)
			.innerJoin(user, eq(user.id, userDeposit.userId))
			.where(and(
				eq(userDeposit.status, 'pending'),
				isNotNull(userDeposit.externalTransactionId),
				gt(userDeposit.requestedAt, sql`now() - interval '1 day'`)
			))
	}

	/** Marks the deposit as paid and credits it in one statement, returns false when that already happened. */
	async complete(id: number): Promise<boolean> {
		const { userDeposit, userBalance } = database.schema,
			{ rows } = await database.execute(sql`
				WITH paid AS (
					UPDATE ${userDeposit} SET "status" = 'completed', "completed_at" = now()
					WHERE "id" = ${id} AND "status" = 'pending'
					RETURNING "user_id", "currency", "amount"
				), updated AS (
					UPDATE ${userBalance} SET "amount" = ${userBalance.amount} + paid."amount" FROM paid
					WHERE ${userBalance.userId} = paid."user_id" AND ${userBalance.currency} = paid."currency"
					RETURNING ${userBalance.id}
				), created AS (
					INSERT INTO ${userBalance} ("user_id", "currency", "amount")
					SELECT "user_id", "currency", "amount" FROM paid WHERE NOT EXISTS (SELECT 1 FROM updated)
				)
				SELECT "user_id" FROM paid
			`)
		return rows.length > 0
	}

	async cancel(id: number) {
		await database.update(database.schema.userDeposit)
			.set({ status: 'cancelled' })
			.where(and(
				eq(database.schema.userDeposit.id, id),
				eq(database.schema.userDeposit.status, 'pending')
			))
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