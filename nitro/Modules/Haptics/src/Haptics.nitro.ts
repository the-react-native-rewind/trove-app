import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Haptics'

export type ImpactStyle = 'light' | 'medium' | 'heavy'
export type NotificationType = 'success' | 'warning' | 'error'

/** Touch feedback. Calls do nothing on devices without a haptics engine. */
@iOS({ language: 'swift', implementation: { className: 'HybridHaptics' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridHaptics' } })
export declare class Haptics extends HybridObject {
  /** A single tap, for buttons and toggles. */
  static impact(style: ImpactStyle): void

  /** A short pattern for an outcome, such as finishing a task. */
  static notification(type: NotificationType): void

  /** A light tick for a value that changes as a control moves. */
  static selection(): void
}
