// Opening links, and receiving the ones that open the app.
//
// NitroUI 0.6.0 has no API for incoming links (upstream issue #902). The
// native projects catch them (ios/NitroUI/SceneDelegate.swift, and the
// activity's intents on Android) and the app-local AppState module hands
// them over.

import { AppState } from 'app-appstate'
import { Linking } from 'nitro-links'

let instance: AppState | undefined

function appState(): AppState {
  instance ??= new AppState()
  return instance
}

/**
 * The scheme of links into this build. The store build registers `trove`,
 * the same as the Expo app it replaces; other builds register `trove-nitro`
 * so both apps can be installed together.
 */
export function urlScheme(): string {
  try {
    return appState().urlScheme || 'trove'
  } catch {
    return 'trove'
  }
}

export function openURL(url: string): Promise<void> {
  return Linking.openURL(url)
}

/** The link that launched the app, if one did. */
export async function getInitialURL(): Promise<string | null> {
  try {
    return appState().getInitialURL() || null
  } catch {
    return null
  }
}

/** Calls `listener` for each link that opens the app. Returns a function that stops listening. */
export function onURL(listener: (url: string) => void): () => void {
  try {
    const subscription = appState().addOnURLListener(listener)
    return () => subscription.remove()
  } catch {
    return () => {}
  }
}

/** A link into this app, for emails that need to send the user back. */
export function createURL(path: string): string {
  return `${urlScheme()}://${path.replace(/^\//, '')}`
}

/**
 * The in-app path a link points at, such as `/invite/abc`, or null for a
 * link that is not this app's.
 */
export function pathFromURL(url: string): string | null {
  const prefix = `${urlScheme()}://`
  if (!url.toLowerCase().startsWith(prefix)) return null
  const rest = url.slice(prefix.length).split('#')[0] ?? ''
  return `/${rest.replace(/^\/+/, '')}`
}
