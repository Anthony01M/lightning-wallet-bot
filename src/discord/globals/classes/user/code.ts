import { and, eq, desc } from "drizzle-orm"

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

	async createRedemption(values: typeof database.schema.codeRedemption.$inferInsert) {
		await database.insert(database.schema.codeRedemption).values(values)
	}
}

export default UserCodeDatabase