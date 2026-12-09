// Opening links, and (not yet) receiving them.
//
// NitroUI 0.2.1 has no API for incoming links (upstream issue #902), so
// `getInitialURL` resolves null and `onURL` never fires until an app-local
// module handles the launch intent and universal links.

import { Linking } from 'nitro-ui-core'

export const scheme = 'trove-nitro'

export function openURL(url: string): Promise<void> {
  return Linking.openURL(url)
}

export async function getInitialURL(): Promise<string | null> {
  return null
}

/** Calls `listener` for each link that opens the app. Returns a function that stops listening. */
export function onURL(_listener: (url: string) => void): () => void {
  return () => {}
}

/** A link into this app, for emails that need to send the user back. */
export function createURL(path: string): string {
  return `${scheme}://${path.replace(/^\//, '')}`
}
