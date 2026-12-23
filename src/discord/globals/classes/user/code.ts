import { and, eq, desc, sql } from "drizzle-orm"

import database from "@/globals/database"

export class UserCodeDatabase {
	async findByCode(code: string) {
		return await database.query.codeGeneration.findFirst({
			where: eq(database.schema.codeGeneration.code, code)
		})
	}

	async createGeneration(values: typeof database.schema.codeGeneration.$inferInsert) {
		await database.insert(database.schema.codeGeneration).values(values)
	}

	async getGenerationsByUser(userId: number) {
		return await database.query.codeGeneration.findMany({
			where: eq(database.schema.codeGeneration.creatorId, userId),
			orderBy: desc(database.schema.codeGeneration.createdAt)
		})
	}

	async getRedemptionsByCodeId(codeId: number) {
		return await database.query.codeRedemption.findMany({
			where: eq(database.schema.codeRedemption.codeId, codeId)
		})
	}

	async getUserRedemptionForCode(codeId: number, redeemerId: number) {
		return await database.query.codeRedemption.findFirst({
			where: and(
				eq(database.schema.codeRedemption.codeId, codeId),
				eq(database.schema.codeRedemption.redeemerId, redeemerId)
			)
		})
	}

	/** Records the redemption and pays it out in one statement, returns null when the code is used up or already redeemed. */
	async redeem(codeId: number, redeemerId: number): Promise<number | null> {
		const { codeGeneration, codeRedemption, userBalance } = database.schema,
			{ rows } = await database.execute<{ amount: string }>(sql`
				WITH code AS (
					SELECT "id", "currency",
						CASE WHEN "is_per_person_amount" THEN "amount" ELSE trunc("amount" / "max_redemptions", 8) END AS "amount"
					FROM ${codeGeneration}
					WHERE "id" = ${codeId}
						AND "max_redemptions" > (SELECT count(*) FROM ${codeRedemption} WHERE "code_id" = ${codeId})
						AND NOT EXISTS (SELECT 1 FROM ${codeRedemption} WHERE "code_id" = ${codeId} AND "redeemer_id" = ${redeemerId})
				), redeemed AS (
					INSERT INTO ${codeRedemption} ("code_id", "redeemer_id") SELECT "id", ${redeemerId}::integer FROM code
				), updated AS (
					UPDATE ${userBalance} SET "amount" = ${userBalance.amount} + code."amount" FROM code
					WHERE ${userBalance.userId} = ${redeemerId} AND ${userBalance.currency} = code."currency"
					RETURNING ${userBalance.id}
				), created AS (
					INSERT INTO ${userBalance} ("user_id", "currency", "amount")
					SELECT ${redeemerId}::integer, "currency", "amount" FROM code WHERE NOT EXISTS (SELECT 1 FROM updated)
				)
				SELECT "amount" FROM code
			`)
		return rows.length > 0 ? Number(rows[0].amount) : null
	}
}

export default UserCodeDatabase