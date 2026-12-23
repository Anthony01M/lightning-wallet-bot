import { and, eq } from "drizzle-orm"

import database from "@/globals/database"

export class UserBlockedDatabase {
	async getMany(userId: number) {
		return await database.query.userBlock.findMany({
			where: eq(database.schema.userBlock.blockerId, userId)
		})
	}

	async isBlocked(userId: number, blockedUserId: number) {
		const result = await database.query.userBlock.findFirst({
			where: and(
				eq(database.schema.userBlock.blockerId, userId),
				eq(database.schema.userBlock.blockedId, blockedUserId)
			)
		})
		return !!result
	}

	async createBlock(blockerId: number, blockedId: number, blockedDiscordId: string) {
		return await database.insert(database.schema.userBlock).values({
			blockerId,
			blockedId,
			blockedDiscordId
		}).returning()
	}

	async deleteBlock(blockerId: number, blockedDiscordId: string) {
		return await database.delete(database.schema.userBlock)
			.where(and(
				eq(database.schema.userBlock.blockerId, blockerId),
				eq(database.schema.userBlock.blockedDiscordId, blockedDiscordId)
			))
			.returning()
	}
}