import { eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildStoreRoleDatabase {
	async getMany(guildId: number) {
		return await database.query.guildSellableRole.findMany({
			where: eq(database.schema.guildSellableRole.guildId, guildId)
		})
	}
}