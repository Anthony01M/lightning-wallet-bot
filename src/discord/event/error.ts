import Event from "@/discord/globals/classes/event"

export default new Event()
	.listenTo((events) => events.Error)
	.listen<string>(async (ctx) => {
		ctx.logger()
			.text(`Error: ${ctx.interaction}`, (c) => c.red)
			.error()
	})