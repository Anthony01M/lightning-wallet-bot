import Event from "@/discord/globals/classes/event"

export default new Event()
	.listenTo((events) => events.Warn)
	.listen<string>(async (ctx) => {
		ctx.logger()
			.text(`Warn: ${ctx.interaction}`, (c) => c.yellow)
			.info()
	})