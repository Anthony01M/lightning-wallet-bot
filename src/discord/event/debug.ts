import Event from "@/discord/globals/classes/event"

export default new Event()
	.listenTo((events) => events.Debug)
	.listen<string>(async (ctx) => {
		ctx.logger()
			.text(`Debug: ${ctx.interaction}`, (c) => c.gray)
			.info()
	})