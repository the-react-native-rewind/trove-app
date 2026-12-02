// Foreground / background changes, from the app-local AppState module.

import { AppState, type AppStateStatus } from 'app-appstate'

let instance: AppState | undefined

function appState(): AppState {
  instance ??= new AppState()
  return instance
}

export type { AppStateStatus }

export function currentAppState(): AppStateStatus {
  return appState().currentState
}

/** Calls `listener` on each change. Returns a function that stops listening. */
export function onAppStateChange(listener: (state: AppStateStatus) => void): () => void {
  const subscription = appState().addOnChangedListener(listener)
  return () => subscription.remove()
}
