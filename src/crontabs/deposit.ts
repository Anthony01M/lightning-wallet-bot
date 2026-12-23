import Crontab from "@/crontab"

import blink from "@/globals/classes/blink"
import logger from "@/globals/logger"

import { UserDepositDatabase } from "@/discord/globals/classes/user/deposit"

const deposits = new UserDepositDatabase()
let running = false

export default new Crontab()
	.cron("*/10 * * * * *")
	.listen(async (ctx) => {
		if (running) return
		running = true
		try {
			for (const deposit of await deposits.getOpen()) {
				try {
					const status = await blink.getInvoiceStatus(deposit.paymentHash!)
					if (status === 'EXPIRED') await deposits.cancel(deposit.id)
					if (status === 'PAID' && await deposits.complete(deposit.id)) {
						// best effort, the user may not accept direct messages
						await ctx.client.users.send(deposit.discordId, `Your deposit of ${Number(deposit.amount)} ${deposit.currency.toUpperCase()} has arrived.`).catch(() => null)
					}
				} catch (error: any) {
					logger().text(`Deposit #${deposit.id} could not be checked: ${error.message}`).error()
				}
			}
		} finally {
			running = false
		}
	})
