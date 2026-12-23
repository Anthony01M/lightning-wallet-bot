import { and, eq } from "drizzle-orm"

import database from "@/globals/database"
import { Storage } from "@/globals/storage"

export interface GuildLevel {
	level: number
	require: { product: number }
	reward: { satoshi: number }
	name: string
}

export class GuildLevelStorage extends Storage<GuildLevel[]> {
	constructor() {
		super("guild/level.json")
	}

	async getLevels(): Promise<GuildLevel[]> {
		return await this.load()
	}

	async getLevel(level: number): Promise<GuildLevel | undefined> {
		const levels = await this.getLevels()
		return levels.find(lvl => lvl.level === level)
	}
}

export class GuildLevelDatabase {
	async get(guildId: number) {
		return await database.query.guildLevel.findFirst({
			where: eq(database.schema.guildLevel.guildId, guildId)
		})
	}

	async getClaims(guildId: number) {
		return await database.query.guildLevelClaim.findMany({
			where: eq(database.schema.guildLevelClaim.guildId, guildId)
		})
	}

	async addExperiencePoints(guildId: number, points: number) {
		await database.transaction(async (tx) => {
			const currentLevel = await tx.query.guildLevel.findFirst({
				where: eq(database.schema.guildLevel.guildId, guildId)
			})
			if (currentLevel) {
				await tx.update(database.schema.guildLevel)
					.set({ xp: currentLevel.xp + points })
					.where(eq(database.schema.guildLevel.guildId, guildId))
			} else {
				await tx.insert(database.schema.guildLevel).values({
					guildId,
					level: 1,
					xp: points,
					updatedAt: new Date()
				})
			}
		})
	}

	async setLevel(guildId: number, level: number) {
		await database.update(database.schema.guildLevel)
			.set({ level })
			.where(eq(database.schema.guildLevel.guildId, guildId))
	}

	async claimLevelReward(guildId: number, level: number) {
		const existing = await database.query.guildLevelClaim.findFirst({
			where: and(
				eq(database.schema.guildLevelClaim.guildId, guildId),
				eq(database.schema.guildLevelClaim.level, level)
			)
		})
		if (existing) return false
		await database.insert(database.schema.guildLevelClaim).values({ guildId, level })
		return true
	}
}