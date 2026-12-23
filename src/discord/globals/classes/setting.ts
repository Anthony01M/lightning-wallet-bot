import { Storage } from "@/globals/storage"

export class Setting extends Storage {
	constructor() {
		super('setting.json')
	}

	async getSetting(key: string) {
		const data = await this.load()
		const parts = key.split('.')
		let cur: any = data
		for (const part of parts) {
			if (cur == null) return undefined
			cur = cur[part]
		}
		return cur
	}
}