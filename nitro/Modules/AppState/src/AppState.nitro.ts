import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/AppState'

/** `active` while the app is in the foreground, `background` otherwise. */
export type AppStateStatus = 'active' | 'background'

export interface AppStateSubscription {
  remove: () => void
}

/** Reports whether the app is in the foreground, and when that changes. */
@iOS({ language: 'swift', implementation: { className: 'HybridAppState' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridAppState' } })
export declare class AppState extends HybridObject {
  public constructor()

  /** The state right now. */
  readonly currentState: AppStateStatus

  /** Calls `listener` each time the app moves between foreground and background. */
  addOnChangedListener(listener: (state: AppStateStatus) => void): AppStateSubscription
}
