import { network } from "@rjweb/utils"

function normalizeIpForFingerprint(ip: string): string {
	const raw = ip.trim(),
		kind = network.isIP(raw, 'v6 | v4')
	try {
		const addr = new network.IPAddress(raw)
		if (kind === 'v6') {
			return new network.Subnet(`${addr.short()}/96`).first().short()
		}
		return addr.long()
	} catch {
		return raw
	}
}

const CRC64_POLY = 0x42F0E1EBA9EA3693n,
	CRC64_TABLE: BigInt64Array = (() => {
		const table: BigInt64Array = new BigInt64Array(256)
		for (let i = 0; i < 256; i++) {
			let crc = BigInt(i) << 56n
			for (let j = 0; j < 8; j++) {
				crc = (crc & (1n << 63n)) ? ((crc << 1n) ^ CRC64_POLY) : (crc << 1n)
			}
			table[i] = crc & ((1n << 64n) - 1n)
		}
		return table
	})()

function crc64(buf: Uint8Array): bigint {
	let crc = 0n
	for (let i = 0; i < buf.length; i++) {
		const idx = Number(((crc >> 56n) ^ BigInt(buf[i])) & 0xffn)
		crc = ((crc << 8n) & ((1n << 64n) - 1n)) ^ CRC64_TABLE[idx]
	}
	return crc & ((1n << 64n) - 1n)
}

export function encrypt(ip: string): string {
	const normalized = normalizeIpForFingerprint(ip),
		encoder = new TextEncoder(),
		buf = encoder.encode(normalized),
		out = crc64(buf)
	return out.toString(16).padStart(16, '0')
}