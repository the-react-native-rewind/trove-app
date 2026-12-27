// Small persistent key-value store for flags and the auth session, on MMKV.
// The async shape matches what Supabase's auth client expects of a storage.

import { MMKV } from 'nitro-mmkv'

let store: MMKV | undefined

function mmkv(): MMKV {
  store ??= new MMKV({ id: 'trove' })
  return store
}

export const storage = {
  /** For settings needed before the first render. */
  getItemSync(key: string): string | null {
    return mmkv().getString(key) ?? null
  },
  async getItem(key: string): Promise<string | null> {
    return mmkv().getString(key) ?? null
  },
  async setItem(key: string, value: string): Promise<void> {
    mmkv().set(key, value)
  },
  async removeItem(key: string): Promise<void> {
    mmkv().remove(key)
  },
}
