import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/AppState'

/** `active` while the app is in the foreground, `background` otherwise. */
export type AppStateStatus = 'active' | 'background'

export interface AppStateSubscription {
  remove: () => void
}

/**
 * Reports whether the app is in the foreground, and the links that open it.
 *
 * The links arrive from the app's own native project: the iOS scene delegate
 * posts them as notifications, and on Android they are read from the
 * activity's intents.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridAppState' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridAppState' } })
export declare class AppState extends HybridObject {
  public constructor()

  /** The state right now. */
  readonly currentState: AppStateStatus

  /** Calls `listener` each time the app moves between foreground and background. */
  addOnChangedListener(listener: (state: AppStateStatus) => void): AppStateSubscription

  /** The scheme of links that open this build, such as `trove`. Empty when none is registered. */
  readonly urlScheme: string

  /** The link that launched the app, or an empty string. */
  getInitialURL(): string

  /** Calls `listener` with each link that opens the app while it is running. */
  addOnURLListener(listener: (url: string) => void): AppStateSubscription
}
