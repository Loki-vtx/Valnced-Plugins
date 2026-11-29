// Registers the /send-as-vtf command. Pick a picture in the command, and the plugin sends it as VTF.
// Debug mode: each step posts a short local message in the channel, so the failing step is visible.
import { messageUtil } from './commands/modules'
import { patchCommands, registerCommand, unpatchCommands } from './commands/commands'
import { ApplicationCommandOptionType } from './commands/types'
import type { Argument } from './commands/types'
import { sendAsVtf } from './send'
import type { Attachment } from './types'

type Cleanup = (...fns: Array<() => unknown>) => unknown

/**
 * Posts a local debug message in the channel. The commands module exposes `sendBotMessage` (its filter key),
 * and the registration code calls `sendMessage`, so both are tried. Falls back to the console.
 */
function say(channelId: string | undefined, content: string): void {
	const text = `[vtf-viewer] ${content}`
	console.log(text)
	if (!channelId || !messageUtil) return
	const util = messageUtil as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>
	try {
		util.sendBotMessage?.(channelId, text)
	} catch {
		try {
			util.sendBotMessage?.(channelId, { content: text })
		} catch {
			// Fall through to sendMessage below.
		}
	}
	try {
		util.sendMessage?.(channelId, { content: text })
	} catch {
		// Nothing else to do.
	}
}

/** The picture the user picked, as a download link. Returns null if the argument has no usable link. */
function pictureFrom(arg: Argument | undefined): Attachment | null {
	const value = arg?.value
	if (typeof value !== 'string' || !/^https?:\/\//.test(value)) return null
	const name = decodeURIComponent(value.split('?')[0]!.split('/').pop() || 'image.png')
	return { id: name, filename: name, url: value }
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
				say(channelId, `step 1: command ran. args=${JSON.stringify(args)}`)

				try {
					const arg = args.find(a => a.name === 'image')
					const picture = pictureFrom(arg)
					if (!channelId || !picture) {
						say(channelId, `step 2: no usable link. argument=${JSON.stringify(arg)} channel=${channelId}`)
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
