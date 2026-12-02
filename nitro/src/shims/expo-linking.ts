// Stands in for expo-linking.
//
// Outgoing links work. NitroUI 0.2.1 has no API for incoming links (upstream
// issue #902), so getInitialURL resolves null and no 'url' events fire until
// the app-local Linking module lands (spec phase 5).

import { Linking } from 'nitro-ui-core'

export const scheme = 'trove-nitro'

export async function getInitialURL(): Promise<string | null> {
  return null
}

export function addEventListener(
  _type: 'url',
  _listener: (event: { url: string }) => void,
): { remove(): void } {
  return { remove() {} }
}

export function createURL(path: string): string {
  return `${scheme}://${path.replace(/^\//, '')}`
}

export function openURL(url: string): Promise<void> {
  return Linking.openURL(url)
}
