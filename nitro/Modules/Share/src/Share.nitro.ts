import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Share'

/** The system share sheet. */
@iOS({ language: 'swift', implementation: { className: 'HybridShare' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridShare' } })
export declare class Share extends HybridObject {
  /**
   * Opens the share sheet for a piece of text, such as a link.
   * Resolves once the sheet is showing; the user's choice is not reported.
   */
  static shareText(text: string, title: string): Promise<void>
}
