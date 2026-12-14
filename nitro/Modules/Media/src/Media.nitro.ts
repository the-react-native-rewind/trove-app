import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Media'

export type MediaKind = 'image' | 'video'

export interface PickedMedia {
  /** A file in the app's temporary folder. */
  uri: string
  kind: MediaKind
  width: number
  height: number
  mimeType: string
}

export interface PickOptions {
  images: boolean
  videos: boolean
  /** Crop a picked image to a centred square. */
  square: boolean
  /** Scale a picked image down so its longer side is at most this many pixels. */
  maxDimension: number
  /** JPEG quality from 0 to 1. Picked images are always saved as JPEG. */
  quality: number
}

export interface UploadResult {
  status: number
  body: string
}

/** The photo library, file upload, video playback and short sounds. */
@iOS({ language: 'swift', implementation: { className: 'HybridMedia' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridMedia' } })
export declare class Media extends HybridObject {
  public constructor()

  /** Shows the system photo picker. Resolves with nothing when it is cancelled. */
  pick(options: PickOptions): Promise<PickedMedia[]>

  /** Sends a local file as the body of a POST request. */
  upload(fileUri: string, url: string, headers: Record<string, string>): Promise<UploadResult>

  /** Plays a video full screen in the system player. */
  playVideo(url: string): void

  /** Loads a bundled sound so the first play does not wait on the file. */
  loadSound(name: string): void

  /** Plays a bundled sound. `rate` changes speed and pitch together; 1 is as recorded. */
  playSound(name: string, rate: number): void
}
