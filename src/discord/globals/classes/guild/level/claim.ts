import { and, eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildLevelClaimDatabase {
	async hasClaimed(guildId: number, level: number) {
		const result = await database.query.guildLevelClaim.findFirst({
			where: and(
				eq(database.schema.guildLevelClaim.guildId, guildId),
				eq(database.schema.guildLevelClaim.level, level)
			)
		})
		return !!result
	}

	async create(guildId: number, level: number) {
		await database.insert(database.schema.guildLevelClaim).values({ guildId, level })
	}
}