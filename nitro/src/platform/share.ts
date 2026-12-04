import { Share } from 'app-share'

/** Opens the system share sheet for a piece of text, such as an invite link. */
export function shareText(text: string, title = ''): Promise<void> {
  return Share.shareText(text, title)
}
