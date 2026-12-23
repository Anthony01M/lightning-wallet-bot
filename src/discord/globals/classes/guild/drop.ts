import database from "@/globals/database"

export class GuildDropDatabase {
	async create(values: typeof database.schema.drop.$inferInsert) {
		return await database.insert(database.schema.drop).values(values).returning()
	}
}