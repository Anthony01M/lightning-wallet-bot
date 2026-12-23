import cache from "@/globals/cache"

export class Cooldown {
	private userId: string
	private action: string

	constructor(userId: string, action: string) {
		this.userId = userId
		this.action = action
	}

	private getKey(): string {
		return `cooldown:${this.userId}:${this.action}`
	}

	async isActive(): Promise<boolean> {
		const key = this.getKey()
		const exists = await cache.exists(key)
		return exists === 1
	}

	async set(durationMs: number): Promise<void> {
		const key = this.getKey()
		const durationSec = Math.ceil(durationMs / 1000)
		await cache.set(key, '1', 'EX', durationSec)
	}

	async getRemaining(): Promise<number> {
		const key = this.getKey()
		const ttl = await cache.ttl(key)
		return ttl > 0 ? ttl * 1000 : 0
	}

	async clear(): Promise<void> {
		const key = this.getKey()
		await cache.del(key)
	}
}
