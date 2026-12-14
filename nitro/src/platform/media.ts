// The app-local Media module: photo picker, file upload, video playback and
// short sounds. NitroUI 0.6.0 ships none of these.

import { Media } from 'app-media'

import { env } from '@/env.generated'
import { supabase } from '@/lib/supabase'

export const media = new Media()

/**
 * Uploads a local file to a Supabase storage bucket.
 *
 * The file is streamed from disk by the platform, so a long video never has
 * to be read into JavaScript memory the way `storage.upload` needs.
 */
export async function uploadFileToStorage(params: {
  bucket: string
  path: string
  fileUri: string
  contentType: string
  upsert?: boolean
}): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in again to upload.')
  const base = env.EXPO_PUBLIC_SUPABASE_URL.replace(/\/$/, '')
  const path = params.path.split('/').map(encodeURIComponent).join('/')
  const result = await media.upload(params.fileUri, `${base}/storage/v1/object/${params.bucket}/${path}`, {
    Authorization: `Bearer ${token}`,
    apikey: env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    'Content-Type': params.contentType,
    'Cache-Control': 'max-age=3600',
    'x-upsert': params.upsert ? 'true' : 'false',
  })
  if (result.status < 200 || result.status >= 300) {
    let message = `Upload failed (${result.status}).`
    try {
      const parsed = JSON.parse(result.body) as { message?: string; error?: string }
      message = parsed.message ?? parsed.error ?? message
    } catch {
      // Not JSON; the status says enough.
    }
    throw new Error(message)
  }
}
