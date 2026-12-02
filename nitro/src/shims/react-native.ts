// Stands in for the few `react-native` exports Trove's non-view logic imports.
// Views are rewritten against nitro-ui-renderer and never import this file.

import { Linking as CoreLinking, Platform as CorePlatform } from 'nitro-ui-core'

type PlatformName = 'ios' | 'android' | 'web'

export const Platform = {
  // Typed to include 'web' because the shared logic compares against it.
  OS: CorePlatform.OS as PlatformName,
  select<T>(options: { ios?: T; android?: T; native?: T; web?: T; default?: T }): T | undefined {
    const os = CorePlatform.OS
    if (os === 'ios' && options.ios !== undefined) return options.ios
    if (os === 'android' && options.android !== undefined) return options.android
    return options.native ?? options.default
  },
}

type AppStateStatus = 'active' | 'background' | 'inactive'

// NitroUI 0.2.1 has no app lifecycle API (upstream issue #902). Until the
// app-local AppState module lands, the app is reported as always active.
export const AppState = {
  currentState: 'active' as AppStateStatus,
  addEventListener(_type: 'change', _listener: (state: AppStateStatus) => void): { remove(): void } {
    return { remove() {} }
  },
}

export const Linking = {
  openURL(url: string): Promise<void> {
    return CoreLinking.openURL(url)
  },
}
