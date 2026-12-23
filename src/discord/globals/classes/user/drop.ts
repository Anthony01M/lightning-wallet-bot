import { eq } from "drizzle-orm"

import database from "@/globals/database"

export class UserDropDatabase {
	async create(values: typeof database.schema.drop.$inferInsert) {
		return await database.insert(database.schema.drop).values(values).returning()
	}

	async update(dropId: number, data: Partial<Record<string, any>>) {
		await database.update(database.schema.drop)
			.set(data)
			.where(eq(database.schema.drop.id, dropId))
	}
}