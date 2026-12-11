// Picking photos and videos from the device library, through the app-local
// Media module (the system photo picker on iOS, the document picker on
// Android).
//
// Changed from the Expo app: a picked photo comes back already scaled down
// and saved as a JPEG, and `squareCrop` takes the centre square instead of
// offering a crop step.

import { media } from './media'

export type PickedAsset = {
  uri: string
  type: 'image' | 'video'
  width?: number
  height?: number
}

export type PickOptions = {
  /** Which kinds of media to offer. */
  media: ('image' | 'video')[]
  /** Crop a picked image to its centre square. */
  squareCrop?: boolean
}

/** Resolves null when the picker is cancelled. */
export async function pickFromLibrary(options: PickOptions): Promise<PickedAsset | null> {
  const [asset] = await media.pick({
    images: options.media.includes('image'),
    videos: options.media.includes('video'),
    square: options.squareCrop === true,
    maxDimension: 2048,
    quality: 0.8,
  })
  if (!asset) return null
  return {
    uri: asset.uri,
    type: asset.kind,
    width: asset.width > 0 ? asset.width : undefined,
    height: asset.height > 0 ? asset.height : undefined,
  }
}
