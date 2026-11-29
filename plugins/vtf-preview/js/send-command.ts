// Registers the /send-as-vtf command. The user picks a picture in the command, and the plugin sends it as VTF.
// Debug mode: each step posts a short local message in the channel, so the failing step is visible.
import { Stores } from '@valenced/discord/flux'
import { messageUtil } from './commands/modules'
import { patchCommands, registerCommand, unpatchCommands } from './commands/commands'
import { ApplicationCommandOptionType } from './commands/types'
import type { Argument } from './commands/types'
import { sendAsVtf } from './send'
import type { Attachment } from './types'

type Cleanup = (...fns: Array<() => unknown>) => unknown

/** Posts a local debug message in the channel, and logs it. Tries both message methods of the commands module. */
function say(channelId: string | undefined, content: string): void {
	const text = `[vtf-viewer] ${content}`
	console.log(text)
	if (!channelId || !messageUtil) return
	const util = messageUtil as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>
	try {
		util.sendBotMessage?.(channelId, text)
	} catch {
		// Try the next method.
	}
	try {
		util.sendMessage?.(channelId, { content: text })
	} catch {
		// Nothing else to do.
	}
}

/**
 * The pictures waiting to be sent in this channel, from Discord's upload store.
 * Discord keeps uploads under different draft types (normal message, slash command, ...), so each type is tried.
 */
function pendingUploads(channelId: string): any[] {
	const store = (Stores as unknown as Record<string, any>).UploadAttachmentStore
	if (!store) return []
	const found: any[] = []
	for (const draftType of [0, 1, 2, 3, 4, 5]) {
		try {
			const list = store.getUploads?.(channelId, draftType)
			if (Array.isArray(list) && list.length > 0) found.push({ draftType, list })
		} catch {
			// This draft type is not valid for the store.
		}
	}
	if (found.length === 0) return []
	// Debug: show how many uploads each draft type has.
	say(channelId, `drafts: ${found.map(f => `${f.draftType}=${f.list.length}`).join(' ')}`)
	return found[0]!.list
}

/** Finds a download link (file:, http(s): or content:) inside an upload object, looking a few levels deep. */
function findLink(value: unknown, depth = 0): string | null {
	if (typeof value === 'string') return /^(file|https?|content):/.test(value) ? value : null
	if (!value || typeof value !== 'object' || depth > 3) return null
	for (const v of Object.values(value as Record<string, unknown>)) {
		const found = findLink(v, depth + 1)
		if (found) return found
	}
	return null
}

/** The picture the argument points to. The argument is a number: the position in the pending uploads. */
function pictureFor(channelId: string, arg: Argument | undefined): Attachment | null {
	const uploads = pendingUploads(channelId)
	const index = Number(arg?.value ?? 0)
	const upload = uploads[index] ?? uploads[0]
	if (!upload) return null
	const link = findLink(upload)
	if (!link) return null
	const name = String(upload.filename ?? upload.item?.filename ?? 'image.png')
	return { id: name, filename: name, url: link }
}

export function installSendCommand(cleanup: Cleanup): void {
	patchCommands()
	cleanup(unpatchCommands)

	cleanup(
		registerCommand({
			name: 'send-as-vtf',
			description: 'Send a picture as a VTF file',
			options: [
				{
					name: 'image',
					description: 'The picture to convert',
					type: ApplicationCommandOptionType.ATTACHMENT,
					required: true,
				},
			],
			execute: async (args: Argument[], ctx: { channel?: { id?: string } }) => {
				const channelId = ctx?.channel?.id
				try {
					const arg = args.find(a => a.name === 'image')
					const uploads = channelId ? pendingUploads(channelId) : []
					if (uploads.length === 0) say(channelId, 'drafts: none has uploads (probed types 0-5)')
					say(channelId, `step 1: ${uploads.length} pending upload(s), argument value=${JSON.stringify(arg?.value)}`)

					const first = uploads[0]
					if (first) {
						const keys = Object.keys(first).join(',')
						const itemKeys = first.item && typeof first.item === 'object' ? Object.keys(first.item).join(',') : '-'
						say(channelId, `step 1b: upload keys=${keys} | item keys=${itemKeys}`)
					}

					const picture = channelId ? pictureFor(channelId, arg) : null
					if (!channelId || !picture) {
						say(channelId, 'step 2: no usable link in the upload')
						return undefined
					}

					say(channelId, `step 2: converting ${picture.url.slice(0, 80)}`)
					await sendAsVtf(channelId, [picture])
					say(channelId, 'step 3: sent')
				} catch (error) {
					say(channelId, `failed: ${String((error as Error)?.message ?? error)}`)
				}
				return undefined
			},
		}),
	)
}
