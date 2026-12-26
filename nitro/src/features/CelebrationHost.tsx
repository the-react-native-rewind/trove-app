import { useEffect } from 'react'

import { registerCelebrate } from '@/lib/celebrate'

/** Mounts once so action completions can fire the native full-page overlay. */
export function CelebrationHost() {
  useEffect(() => {
    registerCelebrate(() => {})
    return () => registerCelebrate(null)
  }, [])
  return null
}
