import { eq, desc, or } from "drizzle-orm"

import database from "@/globals/database"

export class UserActionDatabase {
	async findByIdentification(identification: string) {
		return await database.query.user.findFirst({
			where: or(
				eq(database.schema.user.discordId, identification),
				eq(database.schema.user.id, isNaN(parseInt(identification)) ? -1 : parseInt(identification))
			)
		})
	}

	async createAction(values: typeof database.schema.userAction.$inferInsert) {
		return await database.insert(database.schema.userAction).values(values).returning()
	}

	async getActionsByUser(userId: number) {
		return await database.query.userAction.findMany({
			where: eq(database.schema.userAction.userId, userId),
			orderBy: desc(database.schema.userAction.createdAt)
		})
	}

	async deleteAction(actionId: number) {
		return await database.delete(database.schema.userAction)
			.where(eq(database.schema.userAction.id, actionId))
			.returning()
	}

	async getAllActions() {
		return await database.query.userAction.findMany({
			orderBy: desc(database.schema.userAction.createdAt)
		})
	}
}