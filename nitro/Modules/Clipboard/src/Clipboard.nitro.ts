import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Clipboard'

/** Reads and writes plain text on the system clipboard. */
@iOS({ language: 'swift', implementation: { className: 'HybridClipboard' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridClipboard' } })
export declare class Clipboard extends HybridObject {
  /** Replaces the clipboard contents with `text`. */
  static setString(text: string): void

  /** The clipboard's text, or an empty string when it holds none. */
  static getString(): string
}
