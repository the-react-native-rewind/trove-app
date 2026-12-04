// Picking photos and videos from the device library.
//
// Not ported yet: NitroUI 0.2.1 ships no picker. Until the app-local module
// exists, picking explains that and returns null, the same as a cancel.

import { alertDialog } from '@/lib/dialog'

export type PickedAsset = {
  uri: string
  type: 'image' | 'video'
  width?: number
  height?: number
}

export type PickOptions = {
  /** Which kinds of media to offer. */
  media: ('image' | 'video')[]
  /** Offer a square crop step after picking. */
  squareCrop?: boolean
}

export async function pickFromLibrary(_options: PickOptions): Promise<PickedAsset | null> {
  alertDialog('Not available yet', 'Adding photos and videos is not part of this NitroUI build yet.')
  return null
}
