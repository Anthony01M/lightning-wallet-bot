import { eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildWithdrawDatabase {
	async getMany(guildId: number) {
		return await database.query.guildWithdraw.findMany({
			where: eq(database.schema.guildWithdraw.guildId, guildId)
		})
	}

	async create(values: typeof database.schema.guildWithdraw.$inferInsert) {
		await database.insert(database.schema.guildWithdraw).values(values)
	}
}