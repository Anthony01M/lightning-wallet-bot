import { eq } from "drizzle-orm"

import database from "@/globals/database"
import cache from "@/globals/cache"

import { GuildSettingStorage } from "@/discord/globals/classes/guild/setting"
import { GuildSettingDatabase } from "@/discord/globals/classes/guild/setting"
import { GuildStoreStorage } from "@/discord/globals/classes/guild/store"
import { GuildLevelStorage } from "@/discord/globals/classes/guild/level"
import { GuildLevelDatabase } from "@/discord/globals/classes/guild/level"
import { GuildBalanceDatabase } from "@/discord/globals/classes/guild/balance"
import { GuildDepositDatabase } from "@/discord/globals/classes/guild/deposit"
import { GuildWithdrawDatabase } from "@/discord/globals/classes/guild/withdraw"
import { GuildLevelClaimDatabase } from "@/discord/globals/classes/guild/level/claim"
import { GuildStoreRoleDatabase } from "@/discord/globals/classes/guild/store/role"
import { GuildStorePurchaseDatabase } from "@/discord/globals/classes/guild/store/purchase"

export class Guild {
	constructor(public discordId: string) {
		this._numericId = null
		this._settings = null
		this._level = null
		this._roles = null
		this.levelStorage = new GuildLevelStorage()
		this.settingStorage = new GuildSettingStorage()
		this.storeStorage = new GuildStoreStorage()
		this.settingDatabase = new GuildSettingDatabase()
		this.levelDatabase = new GuildLevelDatabase()
		this.balanceDatabase = new GuildBalanceDatabase()
		this.depositDatabase = new GuildDepositDatabase()
		this.withdrawDatabase = new GuildWithdrawDatabase()
		this.levelClaimDatabase = new GuildLevelClaimDatabase()
		this.storeRoleDatabase = new GuildStoreRoleDatabase()
		this.storePurchaseDatabase = new GuildStorePurchaseDatabase()
	}

	private _numericId: number | null
	private _settings: any | null
	private _level: number | null
	private _roles: any[] | null
	readonly levelStorage: GuildLevelStorage
	readonly settingStorage: GuildSettingStorage
	readonly storeStorage: GuildStoreStorage
	readonly settingDatabase: GuildSettingDatabase
	readonly levelDatabase: GuildLevelDatabase
	readonly balanceDatabase: GuildBalanceDatabase
	readonly depositDatabase: GuildDepositDatabase
	readonly withdrawDatabase: GuildWithdrawDatabase
	readonly levelClaimDatabase: GuildLevelClaimDatabase
	readonly storeRoleDatabase: GuildStoreRoleDatabase
	readonly storePurchaseDatabase: GuildStorePurchaseDatabase

	async exists(): Promise<boolean> {
		return await cache.use(`guild:exists:${this.discordId}`, async () => {
			const result = await database.query.guild.findFirst({
				where: eq(database.schema.guild.discordId, this.discordId)
			})
			return !!result
		}, 60 * 1000)
	}

	async getId(): Promise<number | null> {
		if (this._numericId !== null) return this._numericId
		const cacheKey = `guild:id:${this.discordId}`,
			id = await cache.use(cacheKey, async () => {
				const result = await database.query.guild.findFirst({
					where: eq(database.schema.guild.discordId, this.discordId)
				})
				return result ? result.id : null
			}, 60 * 60 * 1000)
		this._numericId = id
		return id
	}

	async createIfNotExists(data: object): Promise<void> {
		if (await this.exists()) return
		await database.insert(database.schema.guild).values({ discordId: this.discordId, ...data })
		this._numericId = null
	}

	async getSettings(): Promise<any | null> {
		if (this._settings) return this._settings
		const id = await this.getId()
		if (id === null) return null
		const cacheKey = `guild:settings:${id}`,
			result = await cache.use(cacheKey, async () => {
				return await this.settingDatabase.get(id)
			}, 10 * 60 * 1000)
		this._settings = result
		return result
	}

	async getBalances(): Promise<Array<{ currency: string, amount: string }>> {
		const id = await this.getId()
		if (id === null) return []
		const cacheKey = `guild:balances:${id}`,
			results = await cache.use(cacheKey, async () => {
				return await this.balanceDatabase.getMany(id)
			}, 10 * 60 * 1000)
		return results.map((b: any) => ({ currency: b.currency, amount: b.amount }))
	}

	async addExperiencePoints(points: number): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.levelDatabase.addExperiencePoints(id, points)
		await cache.del(`guild:levelProgress:${id}`)
		await cache.del(`guild:availableLevelRewards:${id}`)
	}

	async setLevel(level: number): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.levelDatabase.setLevel(id, level)
		await cache.del(`guild:level:${id}`)
		await cache.del(`guild:levelProgress:${id}`)
		await cache.del(`guild:availableLevelRewards:${id}`)
	}

	async getLevel(): Promise<number> {
		if (this._level !== null) return this._level
		const id = await this.getId()
		if (id === null) return 1
		const cacheKey = `guild:level:${id}`,
			result = await cache.use(cacheKey, async () => {
				return await this.levelDatabase.get(id)
			}, 10 * 60 * 1000)
		this._level = result ? result.level : 1
		return this._level
	}

	async getLevelProgress(): Promise<{ level: number, xp: number }> {
		const id = await this.getId()
		if (id === null) return { level: 1, xp: 0 }
		const cacheKey = `guild:levelProgress:${id}`,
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

	async getThankYouMessage(): Promise<string | null> {
		const settings = await this.getSettings()
		if (!settings) return null
		if (settings.thankYouMessage) return settings.thankYouMessage
		if (settings.store && settings.store.purchase && settings.store.purchase.message)
			return settings.store.purchase.message
		return null
	}

	async setThankYouMessage(msg: string): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.settingDatabase.update(id, { thankYouMessage: msg })
	}

	async setAuditLogChannel(channelId: string): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.settingDatabase.update(id, { auditLogChannelId: channelId })
	}

	async getBoosterRole(): Promise<string | null> {
		const id = await this.getId()
		if (id === null) return null
		const cacheKey = `guild:boosterRole:${id}`,
			result = await cache.use(cacheKey, async () => {
				const setting = await this.settingDatabase.get(id)
				return setting ? setting.boosterRoleId : null
			}, 10 * 60 * 1000)
		return result
	}

	async setBoosterRole(roleId: string): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.settingDatabase.update(id, { boosterRoleId: roleId })
		await cache.del(`guild:boosterRole:${id}`)
	}

	async getStoreStatus(): Promise<boolean> {
		const id = await this.getId()
		if (id === null) return false
		const cacheKey = `guild:storeStatus:${id}`,
			result = await cache.use(cacheKey, async () => {
				const setting = await this.settingDatabase.get(id)
				return setting ? setting.storeEnabled : false
			}, 10 * 60 * 1000)
		return result
	}

	async enableStore(): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.settingDatabase.update(id, { storeEnabled: true })
		await cache.del(`guild:storeStatus:${id}`)
	}

	async disableStore(): Promise<void> {
		const id = await this.getId()
		if (id === null) return
		await this.settingDatabase.update(id, { storeEnabled: false })
		await cache.del(`guild:storeStatus:${id}`)
	}

	async claimLevelReward(level: number): Promise<boolean> {
		const id = await this.getId()
		if (id === null) return false
		const alreadyClaimed = await this.levelClaimDatabase.hasClaimed(id, level)
		if (alreadyClaimed) return false
		const currentLevel = await this.getLevel()
		if (currentLevel < level) return false
		const levelInfo = await this.levelStorage.getLevel(level)
		if (!levelInfo || !levelInfo.reward || !levelInfo.reward.satoshi) return false
		const balance = await this.balanceDatabase.get(id, "satoshi"),
			newAmount = balance
				? (BigInt(balance.amount) + BigInt(levelInfo.reward.satoshi)).toString()
				: levelInfo.reward.satoshi.toString()
		await this.balanceDatabase.setAmount(id, "satoshi", newAmount)
		await this.levelClaimDatabase.create(id, level)
		await cache.del(`guild:levelProgress:${id}`)
		await cache.del(`guild:availableLevelRewards:${id}`)
		return true
	}

	async getStoreRoles(): Promise<any[]> {
		if (this._roles) return this._roles
		const id = await this.getId()
		if (id === null) return []
		const cacheKey = `guild:roles:${id}`,
			roles = await cache.use(cacheKey, async () => {
				return await this.storeRoleDatabase.getMany(id)
			}, 10 * 60 * 1000)
		this._roles = roles
		return roles
	}

	async getMaxStoreRoles(): Promise<number> {
		const id = await this.getId()
		if (id === null) return 3
		const purchases = await this.storePurchaseDatabase.getActivePurchases(id, "sellable_roles")
		let maxTier = 1
		for (const purchase of purchases) {
			if (purchase.tier && purchase.tier > maxTier) maxTier = purchase.tier
		}
		const store = await this.storeStorage.getProductById("sellable_roles")
		if (!store || !store.tiers) return 3
		const tier = store.tiers.find(t => t.tier === maxTier)
		return tier?.amount ?? 3
	}

	async donate(amount: string, userId: number, currency: "satoshi" | "usdt" | "usdc"): Promise<boolean> {
		const id = await this.getId()
		if (id === null) return false
		await this.depositDatabase.create({
			guildId: id,
			fromUserId: userId,
			currency,
			amount,
			status: "completed"
		})
		const balance = await this.balanceDatabase.get(id, currency),
			newAmount = balance
				? (BigInt(balance.amount) + BigInt(amount)).toString()
				: amount
		await this.balanceDatabase.setAmount(id, currency, newAmount)
		return true
	}

	async getServerStats(): Promise<any> {
		const id = await this.getId()
		if (id === null) return {}
		const balances = await this.balanceDatabase.getMany(id),
			level = await this.getLevel()
		return {
			balances,
			level,
		}
	}

	async isRestricted(): Promise<boolean> {
		const result = await database.query.guildAction.findFirst({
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
}