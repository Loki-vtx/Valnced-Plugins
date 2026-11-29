// Reads the bytes of a picture. Android gives pictures as content:// links, which fetch() cannot open,
// so those are read through the native file module first.
import { FileModule } from '@valenced/discord/native'

/** Decodes a base64 string to bytes. */
function fromBase64(text: string): Uint8Array {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
	const clean = text.replace(/[^A-Za-z0-9+/]/g, '')
	const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
	let buffer = 0
	let bits = 0
	let o = 0
	for (const ch of clean) {
		buffer = (buffer << 6) | alphabet.indexOf(ch)
		bits += 6
		if (bits >= 8) {
			bits -= 8
			out[o++] = (buffer >> bits) & 255
		}
	}
	return out.slice(0, o)
}

export async function downloadBytes(url: string): Promise<Uint8Array> {
	const errors: string[] = []

	if (url.startsWith('content://') || url.startsWith('file://')) {
		try {
			const path = url.startsWith('file://') ? url.slice(7) : url
			const base64 = await (FileModule as any).readFile(path, 'base64')
			if (typeof base64 === 'string' && base64.length > 0) return fromBase64(base64)
			errors.push('native read returned nothing')
		} catch (error) {
			errors.push(`native read: ${String((error as Error)?.message ?? error)}`)
		}
	}

	try {
		const res = await fetch(url)
		if (!res.ok) throw new Error(`HTTP ${res.status}`)
		return new Uint8Array(await res.arrayBuffer())
	} catch (error) {
		errors.push(`fetch: ${String((error as Error)?.message ?? error)}`)
	}

	throw new Error(`could not read the picture (${errors.join('; ')})`)
}
