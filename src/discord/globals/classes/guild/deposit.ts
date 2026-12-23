import { eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildDepositDatabase {
	async getMany(guildId: number) {
		return await database.query.guildDeposit.findMany({
			where: eq(database.schema.guildDeposit.guildId, guildId)
		})
	}

	async create(values: typeof database.schema.guildDeposit.$inferInsert) {
		await database.insert(database.schema.guildDeposit).values(values)
	}
}