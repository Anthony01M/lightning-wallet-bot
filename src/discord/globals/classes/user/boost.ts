import { eq } from "drizzle-orm"

import database from "@/globals/database"

export class UserBoostDatabase {
	async getMany(userId: number) {
		return await database.query.userBoost.findMany({
			where: eq(database.schema.userBoost.userId, userId)
		})
	}
}