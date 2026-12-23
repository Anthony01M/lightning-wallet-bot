import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, APIActionRowComponent, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize, SectionBuilder, MessageFlags } from "discord.js"

import { client } from "@/discord"
import getVersion from "@/index"

import { translate } from "@/globals/classes/translation"
import logger from "@/globals/logger"
import db from "@/globals/database"
import cache from "@/globals/cache"
import env from "@/globals/env"

import { PaginateType } from "@/discord/globals/classes/button"
import { Guild } from "@/discord/globals/classes/guild"
import { User } from "@/discord/globals/classes/user"
import classManager from "@/discord/globals/classes"

type PromiseOrNot<T> = T | Promise<T>

const version = getVersion()

export default class Context<Interaction extends any> {
	protected startTime!: number
	public translation: typeof translate

	constructor(interaction: Interaction) {
		this.interaction = interaction
		this.translation = translate
	}

	// getters, as events like GuildCreate or Warn have neither a user nor a guild id
	public get user(): User {
		return classManager.getUser((this.interaction as any).user.id)
	}

	public get guild(): Guild | null {
		const { guildId } = this.interaction as any
		return guildId ? classManager.getGuild(guildId) : null
	}

	public join(...strings: (string | number | undefined | null | boolean)[]): string {
		return strings.filter((str) => str === '' || Boolean(str)).join('\n')
	}

	public Embed() {
		return classManager.createEmbed(this.startTime)
	}

	public async paginate<Data extends any[]>(page: number, direction: PaginateType, count: PromiseOrNot<number>, data: (meta: { take: number, skip: number }) => PromiseOrNot<Data>, itemsPerPage = 10): Promise<[page: number, count: number, data: Data]> {
		if (page < 2 && direction === 'back') page = 1
		page = direction === 'first'
			? 1
			: direction === 'back'
				? page - 1
				: direction === 'next'
					? page + 1
					: page
		const c = await Promise.resolve(count)
		if (direction === 'last') page = Math.ceil((c || 1) / itemsPerPage)
		else page = page > Math.ceil((c || 1) / itemsPerPage) ? Math.ceil((c || 1) / itemsPerPage) : page
		return [page, c, await Promise.resolve(data({ take: itemsPerPage, skip: (page - 1) * itemsPerPage }))]
	}

	public paginateButtons(page: number, count: number, button: (type: PaginateType) => string, itemsPerPage = 10): [APIActionRowComponent<any>, APIActionRowComponent<any>] {
		return [
			new ActionRowBuilder()
				.setComponents(
					new ButtonBuilder()
						.setEmoji(env.EMOJIS.REFRESH)
						.setStyle(ButtonStyle.Primary)
						.setCustomId(button('refresh')),
					new ButtonBuilder()
						.setEmoji(env.EMOJIS.BACK)
						.setDisabled(page === 1)
						.setStyle(ButtonStyle.Primary)
						.setCustomId(button('back')),
					new ButtonBuilder()
						.setLabel(page.toString())
						.setDisabled(true)
						.setStyle(ButtonStyle.Secondary)
						.setCustomId('e'),
					new ButtonBuilder()
						.setEmoji(env.EMOJIS.NEXT)
						.setDisabled(page >= Math.ceil(count / itemsPerPage))
						.setStyle(ButtonStyle.Primary)
						.setCustomId(button('next'))
				),
			new ActionRowBuilder()
				.setComponents(
					new ButtonBuilder()
						.setEmoji(env.EMOJIS.FIRST_PAGE)
						.setLabel('First Page')
						.setStyle(ButtonStyle.Primary)
						.setDisabled(page === 1)
						.setCustomId(button('first')),
					new ButtonBuilder()
						.setEmoji(env.EMOJIS.LAST_PAGE)
						.setLabel('Last Page')
						.setStyle(ButtonStyle.Primary)
						.setDisabled(page >= Math.ceil(count / itemsPerPage))
						.setCustomId(button('last'))
				)
		] as any
	}

	public interaction: Interaction
	public client = client as Client<true>
	public translate = translate
	public User = User
	public Guild = Guild
	public classManager = classManager
	public cache = cache
	public env = env
	public database = db
	public logger = logger
	public appVersion = version

	public V2Flags = MessageFlags.IsComponentsV2

	public Text(content: string): TextDisplayBuilder {
		return new TextDisplayBuilder().setContent(content)
	}

	public Separator(spacing: SeparatorSpacingSize = SeparatorSpacingSize.Small): SeparatorBuilder {
		return new SeparatorBuilder().setDivider(true).setSpacing(spacing)
	}

	public Container(accentColor?: number): ContainerBuilder {
		const container = new ContainerBuilder()
		if (accentColor !== undefined) container.setAccentColor(accentColor)
		return container
	}

	public Section(textContent: string, button?: { label: string, customId: string, style?: ButtonStyle }): SectionBuilder {
		const section = new SectionBuilder()
			.addTextDisplayComponents((td) => td.setContent(textContent))
		if (button) {
			section.setButtonAccessory((btn) =>
				btn.setCustomId(button.customId)
					.setLabel(button.label)
					.setStyle(button.style ?? ButtonStyle.Primary)
			)
		}
		return section
	}
}