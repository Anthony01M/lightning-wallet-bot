import { eq } from "drizzle-orm"

import database from "@/globals/database"
import { Storage } from "@/globals/storage"

export interface GuildSetting {
	[key: string]: any
}

export class GuildSettingStorage extends Storage<GuildSetting> {
	constructor() {
		super("guild/setting.json")
	}

	async getSettings(): Promise<GuildSetting> {
		return await this.load()
	}
}

export class GuildSettingDatabase {
	async get(guildId: number) {
		return await database.query.guildSetting.findFirst({
			where: eq(database.schema.guildSetting.guildId, guildId)
		})
	}

	async update(guildId: number, data: Partial<Record<string, any>>) {
		await database.update(database.schema.guildSetting)
			.set(data)
			.where(eq(database.schema.guildSetting.guildId, guildId))
	}
}