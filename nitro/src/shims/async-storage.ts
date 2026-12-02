// Stands in for @react-native-async-storage/async-storage, backed by MMKV.
// Implements the calls Trove makes: getItem, setItem, removeItem.

import { MMKV } from 'nitro-mmkv'

let store: MMKV | undefined

function storage(): MMKV {
  store ??= new MMKV({ id: 'async-storage' })
  return store
}

const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return storage().getString(key) ?? null
  },
  async setItem(key: string, value: string): Promise<void> {
    storage().set(key, value)
  },
  async removeItem(key: string): Promise<void> {
    storage().remove(key)
  },
}

export default AsyncStorage
