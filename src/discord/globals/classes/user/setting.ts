import { eq } from "drizzle-orm"

import database from "@/globals/database"
import { Storage } from "@/globals/storage"

export interface UserSetting {
	[key: string]: any
}

export class UserSettingStorage extends Storage<UserSetting> {
	constructor() {
		super("user/setting.json")
	}

	async getSettings(): Promise<UserSetting> {
		return await this.load()
	}
}

export class UserSettingDatabase {
	async get(userId: number) {
		return await database.query.userSetting.findFirst({
			where: eq(database.schema.userSetting.userId, userId)
		})
	}

	async update(userId: number, data: Partial<Record<string, any>>) {
		await database.update(database.schema.userSetting)
			.set(data)
			.where(eq(database.schema.userSetting.userId, userId))
	}
}