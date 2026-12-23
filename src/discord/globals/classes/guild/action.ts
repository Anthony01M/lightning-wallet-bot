import { eq, desc, or } from "drizzle-orm"

import database from "@/globals/database"

export class GuildActionDatabase {
	async findByIdentification(identification: string) {
		return await database.query.guild.findFirst({
			where: or(
				eq(database.schema.guild.discordId, identification),
				eq(database.schema.guild.id, isNaN(parseInt(identification)) ? -1 : parseInt(identification))
			)
		})
	}

	async createAction(values: typeof database.schema.guildAction.$inferInsert) {
		return await database.insert(database.schema.guildAction).values(values).returning()
	}

	async getActionsByGuild(guildId: number) {
		return await database.query.guildAction.findMany({
			where: eq(database.schema.guildAction.guildId, guildId),
			orderBy: desc(database.schema.guildAction.createdAt)
		})
	}

	async deleteAction(actionId: number) {
		return await database.delete(database.schema.guildAction)
			.where(eq(database.schema.guildAction.id, actionId))
			.returning()
	}

	async getAllActions() {
		return await database.query.guildAction.findMany({
			orderBy: desc(database.schema.guildAction.createdAt)
		})
	}
}