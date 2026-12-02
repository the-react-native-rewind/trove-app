import { Clipboard } from 'app-clipboard'

/** Puts `text` on the system clipboard. */
export function copyText(text: string): void {
  Clipboard.setString(text)
}

/** The clipboard's text, or an empty string when it holds none. */
export function readText(): string {
  return Clipboard.getString()
}
