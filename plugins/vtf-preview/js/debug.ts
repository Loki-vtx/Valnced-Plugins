// Plugin messages. Toasts are off for now: the toast call used here crashes Discord's toast container.
import { TAG } from './constants'

/** Logs a message to the console. */
export function notify(text: string): void {
	console.log(TAG, text)
}
