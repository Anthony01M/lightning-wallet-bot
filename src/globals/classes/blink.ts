import env from "@/globals/env"

export type BlinkWalletCurrency = "BTC" | "USD"
export type BlinkCurrency = "satoshi" | "usd"
export type BlinkInvoiceStatus = "PAID" | "PENDING" | "EXPIRED"
export type BlinkPaymentStatus = "SUCCESS" | "PENDING" | "FAILURE" | "ALREADY_PAID"
export type BlinkTransactionDirection = "RECEIVE" | "SEND"
export type BlinkTransactionStatus = "FAILURE" | "PENDING" | "SUCCESS"

export interface BlinkWallet {
	id: string
	walletCurrency: BlinkWalletCurrency
	balance: number
}

export interface BlinkInvoice {
	paymentRequest: string
	paymentHash: string
	paymentSecret: string
	satoshis: number
}

export interface BlinkTransaction {
	id: string
	externalId: string | null
	memo: string | null
	direction: BlinkTransactionDirection
	status: BlinkTransactionStatus
	settlementAmount: number
	settlementFee: number
	settlementCurrency: BlinkWalletCurrency
	createdAt: number
}

export interface BlinkPrice {
	satoshi: number
	usdCent: number
}

export interface BlinkInvoiceOptions {
	memo?: string
	/** in minutes */
	expiresIn?: number
	externalId?: string
}

interface GraphQLError {
	message: string
	code?: string
	path?: string[]
}

interface GraphQLResponse<T> {
	data?: T
	errors?: GraphQLError[]
}

export const CURRENCY_TO_WALLET: Record<BlinkCurrency, BlinkWalletCurrency> = {
	satoshi: 'BTC',
	usd: 'USD'
}

export const WALLET_TO_CURRENCY: Record<BlinkWalletCurrency, BlinkCurrency> = {
	BTC: 'satoshi',
	USD: 'usd'
}

/** Blink only knows whole satoshis and whole US cents, anything smaller is cut off. */
export function toUnits(currency: BlinkCurrency, amount: number): number {
	return Math.floor(Number((currency === 'usd' ? amount * 100 : amount).toFixed(6)))
}

export function fromUnits(currency: BlinkCurrency, units: number): number {
	return currency === 'usd' ? units / 100 : units
}

export class BlinkError extends Error {
	public readonly errors: GraphQLError[]

	/** `rejected` is only true when Blink clearly refused, so nothing can have been paid. */
	constructor(errors: GraphQLError[] | string, public readonly rejected: boolean = false) {
		const list = typeof errors === 'string' ? [{ message: errors }] : errors
		super(list.map((error) => error.message).join(', ') || 'Unknown Blink API error')
		this.name = 'BlinkError'
		this.errors = list
	}
}

const WALLETS_QUERY = `query Wallets {
	me {
		defaultAccount {
			wallets {
				id
				walletCurrency
				balance
			}
		}
	}
}`

const PRICE_QUERY = `query Price($currency: DisplayCurrency!) {
	realtimePrice(currency: $currency) {
		btcSatPrice { base offset }
		usdCentPrice { base offset }
	}
}`

const TRANSACTIONS_QUERY = `query Transactions($first: Int!) {
	me {
		defaultAccount {
			transactions(first: $first) {
				edges {
					node {
						id
						externalId
						memo
						direction
						status
						settlementAmount
						settlementFee
						settlementCurrency
						createdAt
					}
				}
			}
		}
	}
}`

const INVOICE_STATUS_QUERY = `query InvoiceStatus($input: LnInvoicePaymentStatusByHashInput!) {
	lnInvoicePaymentStatusByHash(input: $input) {
		status
		paymentHash
	}
}`

const DEFAULT_WALLET_QUERY = `query DefaultWallet($username: Username!, $walletCurrency: WalletCurrency) {
	accountDefaultWallet(username: $username, walletCurrency: $walletCurrency) {
		id
		walletCurrency
	}
}`

const INVOICE_FRAGMENT = `invoice {
			paymentRequest
			paymentHash
			paymentSecret
			satoshis
		}
		errors { message code path }`

const BTC_INVOICE_MUTATION = `mutation BtcInvoiceCreate($input: LnInvoiceCreateInput!) {
	lnInvoiceCreate(input: $input) {
		${INVOICE_FRAGMENT}
	}
}`

const USD_INVOICE_MUTATION = `mutation UsdInvoiceCreate($input: LnUsdInvoiceCreateInput!) {
	lnUsdInvoiceCreate(input: $input) {
		${INVOICE_FRAGMENT}
	}
}`

const INVOICE_CANCEL_MUTATION = `mutation InvoiceCancel($input: LnInvoiceCancelInput!) {
	lnInvoiceCancel(input: $input) {
		errors { message code path }
	}
}`

const INVOICE_PAY_MUTATION = `mutation InvoicePaymentSend($input: LnInvoicePaymentInput!) {
	lnInvoicePaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const NO_AMOUNT_BTC_PAY_MUTATION = `mutation NoAmountInvoicePaymentSend($input: LnNoAmountInvoicePaymentInput!) {
	lnNoAmountInvoicePaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const NO_AMOUNT_USD_PAY_MUTATION = `mutation NoAmountUsdInvoicePaymentSend($input: LnNoAmountUsdInvoicePaymentInput!) {
	lnNoAmountUsdInvoicePaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const ADDRESS_PAY_MUTATION = `mutation LnAddressPaymentSend($input: LnAddressPaymentSendInput!) {
	lnAddressPaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const INTRA_LEDGER_BTC_MUTATION = `mutation IntraLedgerPaymentSend($input: IntraLedgerPaymentSendInput!) {
	intraLedgerPaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const INTRA_LEDGER_USD_MUTATION = `mutation IntraLedgerUsdPaymentSend($input: IntraLedgerUsdPaymentSendInput!) {
	intraLedgerUsdPaymentSend(input: $input) {
		status
		errors { message code path }
	}
}`

const BTC_FEE_PROBE_MUTATION = `mutation BtcFeeProbe($input: LnInvoiceFeeProbeInput!) {
	lnInvoiceFeeProbe(input: $input) {
		amount
		errors { message code path }
	}
}`

const USD_FEE_PROBE_MUTATION = `mutation UsdFeeProbe($input: LnUsdInvoiceFeeProbeInput!) {
	lnUsdInvoiceFeeProbe(input: $input) {
		amount
		errors { message code path }
	}
}`

export class Blink {
	private readonly url: string
	private readonly key: string
	private wallets: BlinkWallet[] | null = null

	constructor(key: string = env.BLINK_API_KEY, url: string = env.BLINK_API_URL) {
		this.key = key
		this.url = url
	}

	private async request<T>(query: string, variables: Record<string, any> = {}): Promise<T> {
		const response = await fetch(this.url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-API-KEY': this.key
			},
			body: JSON.stringify({ query, variables }),
			signal: AbortSignal.timeout(30_000)
		})

		if (!response.ok) throw new BlinkError(`Blink API responded with ${response.status} ${response.statusText}`, [400, 401, 403, 429].includes(response.status))

		const body = await response.json() as GraphQLResponse<T>
		if (body.errors?.length) throw new BlinkError(body.errors)
		if (!body.data) throw new BlinkError('Blink API returned no data')

		return body.data
	}

	private payload<T extends { errors?: GraphQLError[] | null }>(payload: T | null | undefined): T {
		if (!payload) throw new BlinkError('Blink API returned an empty payload')
		if (payload.errors?.length) throw new BlinkError(payload.errors, true)
		return payload
	}

	async getWallets(refresh: boolean = false): Promise<BlinkWallet[]> {
		if (this.wallets && !refresh) return this.wallets

		const data = await this.request<{ me: { defaultAccount: { wallets: BlinkWallet[] } } | null }>(WALLETS_QUERY)
		if (!data.me) throw new BlinkError('Blink API key is not linked to an account')

		this.wallets = data.me.defaultAccount.wallets
		return this.wallets
	}

	async getWallet(currency: BlinkCurrency, refresh: boolean = false): Promise<BlinkWallet> {
		const target = CURRENCY_TO_WALLET[currency],
			wallets = await this.getWallets(refresh),
			wallet = wallets.find((wallet) => wallet.walletCurrency === target)

		if (!wallet) throw new BlinkError(`No ${target} wallet found on the Blink account`)
		return wallet
	}

	async getWalletId(currency: BlinkCurrency): Promise<string> {
		return (await this.getWallet(currency)).id
	}

	async getBalance(currency: BlinkCurrency): Promise<number> {
		return (await this.getWallet(currency, true)).balance
	}

	async getBalances(): Promise<Record<BlinkCurrency, number>> {
		const wallets = await this.getWallets(true),
			balances: Record<BlinkCurrency, number> = { satoshi: 0, usd: 0 }

		for (const wallet of wallets) {
			const currency = WALLET_TO_CURRENCY[wallet.walletCurrency]
			if (currency) balances[currency] = wallet.balance
		}

		return balances
	}

	async getPrice(currency: string = 'USD'): Promise<BlinkPrice> {
		const data = await this.request<{
			realtimePrice: {
				btcSatPrice: { base: number, offset: number }
				usdCentPrice: { base: number, offset: number }
			}
		}>(PRICE_QUERY, { currency })

		return {
			satoshi: data.realtimePrice.btcSatPrice.base / 10 ** data.realtimePrice.btcSatPrice.offset,
			usdCent: data.realtimePrice.usdCentPrice.base / 10 ** data.realtimePrice.usdCentPrice.offset
		}
	}

	async getTransactions(first: number = 25): Promise<BlinkTransaction[]> {
		const data = await this.request<{
			me: { defaultAccount: { transactions: { edges: { node: BlinkTransaction }[] } | null } } | null
		}>(TRANSACTIONS_QUERY, { first })

		return data.me?.defaultAccount.transactions?.edges.map((edge) => edge.node) ?? []
	}

	async createInvoice(currency: BlinkCurrency, amount: number, options: BlinkInvoiceOptions = {}): Promise<BlinkInvoice> {
		const walletId = await this.getWalletId(currency),
			input = {
				walletId,
				amount: Math.round(amount),
				memo: options.memo,
				expiresIn: options.expiresIn,
				externalId: options.externalId
			}

		if (currency === 'usd') {
			const data = await this.request<{ lnUsdInvoiceCreate: { invoice: BlinkInvoice | null, errors?: GraphQLError[] } }>(USD_INVOICE_MUTATION, { input }),
				payload = this.payload(data.lnUsdInvoiceCreate)

			if (!payload.invoice) throw new BlinkError('Blink API did not return an invoice')
			return payload.invoice
		}

		const data = await this.request<{ lnInvoiceCreate: { invoice: BlinkInvoice | null, errors?: GraphQLError[] } }>(BTC_INVOICE_MUTATION, { input }),
			payload = this.payload(data.lnInvoiceCreate)

		if (!payload.invoice) throw new BlinkError('Blink API did not return an invoice')
		return payload.invoice
	}

	async getInvoiceStatus(paymentHash: string): Promise<BlinkInvoiceStatus> {
		const data = await this.request<{
			lnInvoicePaymentStatusByHash: { status: BlinkInvoiceStatus | null }
		}>(INVOICE_STATUS_QUERY, { input: { paymentHash } })

		return data.lnInvoicePaymentStatusByHash.status ?? 'PENDING'
	}

	async isInvoicePaid(paymentHash: string): Promise<boolean> {
		return await this.getInvoiceStatus(paymentHash) === 'PAID'
	}

	async cancelInvoice(currency: BlinkCurrency, paymentHash: string): Promise<boolean> {
		const walletId = await this.getWalletId(currency),
			data = await this.request<{ lnInvoiceCancel: { errors?: GraphQLError[] } }>(INVOICE_CANCEL_MUTATION, {
				input: { walletId, paymentHash }
			})

		this.payload(data.lnInvoiceCancel)
		return true
	}

	async payInvoice(currency: BlinkCurrency, paymentRequest: string, memo?: string): Promise<BlinkPaymentStatus> {
		const walletId = await this.getWalletId(currency),
			data = await this.request<{ lnInvoicePaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(INVOICE_PAY_MUTATION, {
				input: { walletId, paymentRequest, memo }
			})

		return this.payload(data.lnInvoicePaymentSend).status ?? 'PENDING'
	}

	async payNoAmountInvoice(currency: BlinkCurrency, paymentRequest: string, amount: number, memo?: string): Promise<BlinkPaymentStatus> {
		const walletId = await this.getWalletId(currency),
			input = { walletId, paymentRequest, amount: Math.round(amount), memo }

		if (currency === 'usd') {
			const data = await this.request<{ lnNoAmountUsdInvoicePaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(NO_AMOUNT_USD_PAY_MUTATION, { input })
			return this.payload(data.lnNoAmountUsdInvoicePaymentSend).status ?? 'PENDING'
		}

		const data = await this.request<{ lnNoAmountInvoicePaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(NO_AMOUNT_BTC_PAY_MUTATION, { input })
		return this.payload(data.lnNoAmountInvoicePaymentSend).status ?? 'PENDING'
	}

	async payLightningAddress(currency: BlinkCurrency, lnAddress: string, satoshis: number): Promise<BlinkPaymentStatus> {
		const walletId = await this.getWalletId(currency),
			data = await this.request<{ lnAddressPaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(ADDRESS_PAY_MUTATION, {
				input: { walletId, lnAddress, amount: Math.round(satoshis) }
			})

		return this.payload(data.lnAddressPaymentSend).status ?? 'PENDING'
	}

	async payWallet(currency: BlinkCurrency, recipientWalletId: string, amount: number, memo?: string): Promise<BlinkPaymentStatus> {
		const walletId = await this.getWalletId(currency),
			input = { walletId, recipientWalletId, amount: Math.round(amount), memo }

		if (currency === 'usd') {
			const data = await this.request<{ intraLedgerUsdPaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(INTRA_LEDGER_USD_MUTATION, { input })
			return this.payload(data.intraLedgerUsdPaymentSend).status ?? 'PENDING'
		}

		const data = await this.request<{ intraLedgerPaymentSend: { status: BlinkPaymentStatus | null, errors?: GraphQLError[] } }>(INTRA_LEDGER_BTC_MUTATION, { input })
		return this.payload(data.intraLedgerPaymentSend).status ?? 'PENDING'
	}

	async resolveUsername(username: string, currency: BlinkCurrency): Promise<string> {
		const data = await this.request<{ accountDefaultWallet: { id: string, walletCurrency: BlinkWalletCurrency } | null }>(DEFAULT_WALLET_QUERY, {
			username,
			walletCurrency: CURRENCY_TO_WALLET[currency]
		})

		if (!data.accountDefaultWallet) throw new BlinkError(`No Blink account found for "${username}"`)
		return data.accountDefaultWallet.id
	}

	async probeFee(currency: BlinkCurrency, paymentRequest: string): Promise<number> {
		const walletId = await this.getWalletId(currency),
			input = { walletId, paymentRequest }

		if (currency === 'usd') {
			const data = await this.request<{ lnUsdInvoiceFeeProbe: { amount: number | null, errors?: GraphQLError[] } }>(USD_FEE_PROBE_MUTATION, { input })
			return this.payload(data.lnUsdInvoiceFeeProbe).amount ?? 0
		}

		const data = await this.request<{ lnInvoiceFeeProbe: { amount: number | null, errors?: GraphQLError[] } }>(BTC_FEE_PROBE_MUTATION, { input })
		return this.payload(data.lnInvoiceFeeProbe).amount ?? 0
	}
}

export default new Blink()
