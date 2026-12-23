import { and, eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildStorePurchaseDatabase {
	async getActivePurchases(guildId: number, productId: string) {
		return await database.query.guildStorePurchase.findMany({
			where: and(
				eq(database.schema.guildStorePurchase.guildId, guildId),
				eq(database.schema.guildStorePurchase.productId, productId),
				eq(database.schema.guildStorePurchase.isActive, true)
			)
		})
	}
}