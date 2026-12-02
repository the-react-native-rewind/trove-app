// NitroUI version of src/lib/supabase.ts. Same client and options; only the
// host wiring differs:
//
// - Config comes from the generated env file. NitroUI 0.2.1 has no .env
//   support and types `process.env` as a string.
// - The session is stored through the AsyncStorage shim (MMKV).
// - No URL polyfill: the runtime ships a native URL.

import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { AppState } from 'react-native'

import { env } from '~/env.generated'

import type { Database } from './database.types'

const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL
const supabaseKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase config. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in the repo root .env, then run `bun run env`.',
  )
}

export const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})

// Refresh the session while the app is in the foreground; pause it in the
// background.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh()
  } else {
    supabase.auth.stopAutoRefresh()
  }
})
