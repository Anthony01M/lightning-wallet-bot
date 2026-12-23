import { and, eq } from "drizzle-orm"

import database from "@/globals/database"
import { Storage } from "@/globals/storage"

export interface UserLevel {
	level: number
	require: { product: number }
	reward: { satoshi: number }
	name: string
}

export class UserLevelStorage extends Storage<UserLevel[]> {
	constructor() {
		super("user/level.json")
	}

	async getLevels(): Promise<UserLevel[]> {
		return await this.load()
	}

	async getLevel(level: number): Promise<UserLevel | undefined> {
		const levels = await this.getLevels()
		return levels.find(lvl => lvl.level === level)
	}
}

export class UserLevelDatabase {
	async get(userId: number) {
		return await database.query.userLevel.findFirst({
			where: eq(database.schema.userLevel.userId, userId)
		})
	}

	async getClaims(userId: number) {
		return await database.query.userLevelClaim.findMany({
			where: eq(database.schema.userLevelClaim.userId, userId)
		})
	}

	async addExperiencePoints(userId: number, points: number) {
		await database.transaction(async (tx) => {
			const currentLevel = await tx.query.userLevel.findFirst({
				where: eq(database.schema.userLevel.userId, userId)
			})
			if (currentLevel) {
				await tx.update(database.schema.userLevel)
					.set({ xp: currentLevel.xp + points })
					.where(eq(database.schema.userLevel.userId, userId))
			} else {
				await tx.insert(database.schema.userLevel).values({
					userId,
					level: 1,
					xp: points,
					updatedAt: new Date()
				})
			}
		})
	}

	async setLevel(userId: number, level: number) {
		await database.update(database.schema.userLevel)
			.set({ level })
			.where(eq(database.schema.userLevel.userId, userId))
	}

	async claimLevelReward(userId: number, level: number) {
		const existing = await database.query.userLevelClaim.findFirst({
			where: and(
				eq(database.schema.userLevelClaim.userId, userId),
				eq(database.schema.userLevelClaim.level, level)
			)
		})
		if (existing) return false
		await database.insert(database.schema.userLevelClaim).values({ userId, level })
		return true
	}
}