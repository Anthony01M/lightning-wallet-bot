import { eq } from "drizzle-orm"

import database from "@/globals/database"
import cache from "@/globals/cache"

import { UserSettingStorage } from "@/discord/globals/classes/user/setting"
import { UserSettingDatabase } from "@/discord/globals/classes/user/setting"
import { UserStoreStorage } from "@/discord/globals/classes/user/store"
import { UserLevelStorage } from "@/discord/globals/classes/user/level"
import { UserLevelDatabase } from "@/discord/globals/classes/user/level"
import { UserBalanceDatabase } from "@/discord/globals/classes/user/balance"
import { UserBlockedDatabase } from "@/discord/globals/classes/user/blocked"
import { UserDepositDatabase } from "@/discord/globals/classes/user/deposit"
import { UserWithdrawDatabase } from "@/discord/globals/classes/user/withdraw"
import { UserWalletDatabase } from "@/discord/globals/classes/user/wallet"
import { UserFriendDatabase } from "@/discord/globals/classes/user/friend"
import { UserBoostDatabase } from "@/discord/globals/classes/user/boost"
import { UserDropDatabase } from "@/discord/globals/classes/user/drop"
import { UserCodeDatabase } from "@/discord/globals/classes/user/code"

export class User {
	constructor(public discordId: string) {
		this._numericId = null
		this._settings = null
		this._level = null
		this._wallets = null
		this.levelStorage = new UserLevelStorage()
		this.settingStorage = new UserSettingStorage()
		this.storeStorage = new UserStoreStorage()
		this.settingDatabase = new UserSettingDatabase()
		this.levelDatabase = new UserLevelDatabase()
		this.balanceDatabase = new UserBalanceDatabase()
		this.blockedDatabase = new UserBlockedDatabase()
		this.depositDatabase = new UserDepositDatabase()
		this.withdrawDatabase = new UserWithdrawDatabase()
		this.walletDatabase = new UserWalletDatabase()
		this.friendDatabase = new UserFriendDatabase()
		this.boostDatabase = new UserBoostDatabase()
		this.dropDatabase = new UserDropDatabase()
		this.codeDatabase = new UserCodeDatabase()
	}

	private _numericId: number | null
	private _settings: any | null
	private _level: number | null
	private _wallets: any[] | null
	readonly levelStorage: UserLevelStorage
	readonly settingStorage: UserSettingStorage
	readonly storeStorage: UserStoreStorage
	readonly settingDatabase: UserSettingDatabase
	readonly levelDatabase: UserLevelDatabase
	readonly balanceDatabase: UserBalanceDatabase
	readonly blockedDatabase: UserBlockedDatabase
	readonly depositDatabase: UserDepositDatabase
	readonly withdrawDatabase: UserWithdrawDatabase
	readonly walletDatabase: UserWalletDatabase
	readonly friendDatabase: UserFriendDatabase
	readonly boostDatabase: UserBoostDatabase
	readonly dropDatabase: UserDropDatabase
	readonly codeDatabase: UserCodeDatabase

	async exists(): Promise<boolean> {
		return await cache.use(`user:exists:${this.discordId}`, async () => {
			const result = await database.query.user.findFirst({
				where: eq(database.schema.user.discordId, this.discordId)
			})
			return !!result
		}, 60 * 1000)
	}

	async getId(): Promise<number | null> {
		if (this._numericId !== null) return this._numericId
		const cacheKey = `user:id:${this.discordId}`,
			id = await cache.use(cacheKey, async () => {
				const result = await database.query.user.findFirst({
					where: eq(database.schema.user.discordId, this.discordId)
				})
				return result ? result.id : null
			}, 60 * 60 * 1000)
		this._numericId = id
		return id
	}

	async createIfNotExists(data: object = {}): Promise<void> {
		if (await this.exists()) return
		await database.insert(database.schema.user).values({ discordId: this.discordId, ...data }).onConflictDoNothing()
		await cache.del(`user:exists:${this.discordId}`, `user:id:${this.discordId}`)
		this._numericId = null
	}

	async getSettings(): Promise<any | null> {
		if (this._settings) return this._settings
		const id = await this.getId()
		if (id === null) return null
		const cacheKey = `user:settings:${id}`,
			result = await cache.use(cacheKey, async () => {
				return await this.settingDatabase.get(id)
			}, 10 * 60 * 1000)
		this._settings = result
		return result
	}

	async getBalances(): Promise<Array<{ currency: string, amount: string }>> {
		const id = await this.getId()
		if (id === null) return []
		const results = await this.balanceDatabase.getMany(id)
		return results.map((b: any) => ({ currency: b.currency, amount: b.amount }))
	}

	async hasBalance(currency: string, amount: number): Promise<boolean> {
		const balances = await this.getBalances()
		return Number(balances.find((b) => b.currency === currency)?.amount ?? 0) >= amount
	}

	async addExperiencePoints(points: number): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.levelDatabase.addExperiencePoints(id, points)
		await cache.del(`user:levelProgress:${id}`)
		await cache.del(`user:availableLevelRewards:${id}`)
	}

	async setLevel(level: number): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.levelDatabase.setLevel(id, level)
		await cache.del(`user:level:${id}`)
		await cache.del(`user:levelProgress:${id}`)
		await cache.del(`user:availableLevelRewards:${id}`)
	}

	async getLevel(): Promise<number> {
		if (this._level !== null) return this._level
		const id = await this.getId()
		if (id === null) return 1
		const cacheKey = `user:level:${id}`,
			result = await cache.use(cacheKey, async () => {
				return await this.levelDatabase.get(id)
			}, 10 * 60 * 1000)
		this._level = result ? result.level : 1
		return this._level
	}

	async getLevelProgress(): Promise<{ level: number, xp: number }> {
		const id = await this.getId()
		if (id === null) return { level: 1, xp: 0 }
		const cacheKey = `user:levelProgress:${id}`,
			result = await cache.use(cacheKey, async () => {
				return await this.levelDatabase.get(id)
			}, 10 * 60 * 1000)
		return result ? { level: result.level, xp: result.xp } : { level: 1, xp: 0 }
	}

	async getAvailableLevelRewards(): Promise<Array<{ level: number, reward: any }>> {
		const id = await this.getId()
		if (id === null) return []
		const currentLevel = await this.getLevel(),
			claimed = await this.levelDatabase.getClaims(id),
			claimedLevels = new Set(claimed.map((c: any) => c.level)),
			allLevels = await this.levelStorage.getLevels()
		return allLevels
			.filter((lvl: any) => lvl.level <= currentLevel && !claimedLevels.has(lvl.level) && lvl.reward && lvl.reward.satoshi)
			.map((lvl: any) => ({ level: lvl.level, reward: lvl.reward }))
	}

	async getFriends(): Promise<any[]> {
		const id = await this.getId()
		if (id === null) return []
		return await this.friendDatabase.getMany(id)
	}

	async getFriendRequestsSent(): Promise<any[]> {
		const id = await this.getId()
		if (id === null) return []
		return await this.friendDatabase.getRequestsSent(id)
	}

	async getFriendRequestsReceived(): Promise<any[]> {
		const id = await this.getId()
		if (id === null) return []
		return await this.friendDatabase.getRequestsReceived(id)
	}

	async getBlockedUsers(): Promise<any[]> {
		const id = await this.getId()
		if (id === null) return []
		return await this.blockedDatabase.getMany(id)
	}

	async getWallets(): Promise<any[]> {
		const id = await this.getId()
		if (id === null) return []
		if (this._wallets) return this._wallets
		const wallets = await this.walletDatabase.getMany(id)
		this._wallets = wallets
		return wallets
	}

	async isRestricted(): Promise<boolean> {
		const result = await database.query.userAction.findFirst({
			where: (table) =>
				eq(table.discordId, this.discordId),
			orderBy: (table) => table.createdAt
		})

		if (!result) return false
		if (result.expiresAt && new Date(result.expiresAt) < new Date()) {
			return false
		}

		return true
	}

	async getHugeAmountThreshold(currency: string): Promise<number> {
		const id = await this.getId()
		if (id === null) return this.settingStorage.getHugeAmountThreshold(currency)
		return await this.settingDatabase.getHugeAmountThreshold(id, currency, this.settingStorage)
	}

	async isHugeAmount(amount: number, currency: string): Promise<boolean> {
		const threshold = await this.getHugeAmountThreshold(currency)
		return amount >= threshold
	}
}