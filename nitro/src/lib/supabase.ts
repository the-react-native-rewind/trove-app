import { createClient } from '@supabase/supabase-js'

import { env } from '@/env.generated'
import { onAppStateChange } from '@/platform/appState'
import { storage } from '@/platform/storage'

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
    storage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})

// Refresh the session while the app is in the foreground; pause it in the
// background.
onAppStateChange((state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh()
  } else {
    supabase.auth.stopAutoRefresh()
  }
})
