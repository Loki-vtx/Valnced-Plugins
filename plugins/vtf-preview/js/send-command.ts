// Registers the /send-as-vtf command. Pick a picture in the command, and the plugin sends it as VTF.
import { patchCommands, registerCommand, unpatchCommands } from './commands/commands'
import { ApplicationCommandOptionType } from './commands/types'
import type { Argument } from './commands/types'
import { sendAsVtf } from './send'
import type { Attachment } from './types'

type Cleanup = (...fns: Array<() => unknown>) => unknown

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
				const arg = args.find(a => a.name === 'image')
				const channelId = ctx.channel?.id
				const picture = pictureFrom(arg)

				if (!channelId || !picture) {
					// Debug output: shows the argument's shape, so the next version can read the picture.
					return {
						content: `[vtf-viewer] debug: no usable picture. argument=${JSON.stringify(arg)} channel=${channelId}`,
					}
				}

				try {
					await sendAsVtf(channelId, [picture])
				} catch (error) {
					return { content: `[vtf-viewer] send failed: ${String((error as Error)?.message ?? error)}` }
				}
				return undefined
			},
		}),
	)
}
