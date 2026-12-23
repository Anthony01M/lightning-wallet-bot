import { and, eq, sql } from "drizzle-orm"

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

	// a single statement, as nothing else can then run between the update and the insert
	async credit(guildId: number, currency: string, amount: number | string): Promise<void> {
		const { guildBalance } = database.schema,
			value = sql`${amount}::numeric(20, 8)`
		await database.execute(sql`
			WITH updated AS (
				UPDATE ${guildBalance} SET "amount" = ${guildBalance.amount} + ${value}
				WHERE ${guildBalance.guildId} = ${guildId} AND ${guildBalance.currency} = ${currency}::currency
				RETURNING "id"
			)
			INSERT INTO ${guildBalance} ("guild_id", "currency", "amount")
			SELECT ${guildId}::integer, ${currency}::currency, ${value}
			WHERE NOT EXISTS (SELECT 1 FROM updated)
		`)
	}
}