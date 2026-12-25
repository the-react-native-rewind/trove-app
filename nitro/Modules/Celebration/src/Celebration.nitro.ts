import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Celebration'

/**
 * Native particle celebrations drawn with CAEmitterLayer on iOS and Mac Catalyst.
 * Calls do nothing on platforms without that overlay.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridCelebration' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridCelebration' } })
export declare class Celebration extends HybridObject {
  /** A short, localized spark burst for finishing one action. */
  static playActionSpark(): void

  /** A full-screen confetti burst for a major celebration, such as clearing the day. */
  static playConfetti(): void
}
