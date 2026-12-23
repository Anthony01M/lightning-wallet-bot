import { and, eq } from "drizzle-orm"

import database from "@/globals/database"

export class GuildBalanceDatabase {
	async getMany(guildId: number) {
		return await database.query.guildBalance.findMany({
			where: eq(database.schema.guildBalance.guildId, guildId)
		})
	}

	async get(guildId: number, currency: string) {
		return await database.query.guildBalance.findFirst({
			where: and(
				eq(database.schema.guildBalance.guildId, guildId),
				eq(database.schema.guildBalance.currency, currency as any)
			)
		})
	}

	async setAmount(guildId: number, currency: string, amount: string) {
		const existing = await this.get(guildId, currency)
		if (existing) {
			await database.update(database.schema.guildBalance)
				.set({ amount })
				.where(and(
					eq(database.schema.guildBalance.guildId, guildId),
					eq(database.schema.guildBalance.currency, currency as any)
				))
			return
		}
		await database.insert(database.schema.guildBalance).values({ guildId, currency: currency as any, amount })
	}
}