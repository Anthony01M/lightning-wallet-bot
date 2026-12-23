import { WalletStorage } from "@/discord/globals/classes/wallet"
import CustomEmbed from "@/discord/globals/classes/customEmbed"
import { StoreStorage } from "@/discord/globals/classes/store"
import { BoostStorage } from "@/discord/globals/classes/boost"
import { Setting } from "@/discord/globals/classes/setting"
import { Guild } from "@/discord/globals/classes/guild"
import { User } from "@/discord/globals/classes/user"
import emoji from "@/discord/globals/classes/emoji"

class ClassManager {
	public readonly boost: BoostStorage
	public readonly wallet: WalletStorage
	public readonly setting: Setting
	public readonly store: StoreStorage
	public readonly emoji: typeof emoji

	constructor() {
		this.boost = new BoostStorage()
		this.wallet = new WalletStorage()
		this.setting = new Setting()
		this.store = new StoreStorage()
		this.emoji = emoji
	}

	public getUser(discordId: string): User {
		return new User(discordId)
	}

	public getGuild(discordId: string): Guild {
		return new Guild(discordId)
	}

	public createEmbed(startTime?: number): CustomEmbed {
		return new CustomEmbed(startTime ? performance.now() - startTime : 0)
	}
}

const classManager = new ClassManager()
export default classManager