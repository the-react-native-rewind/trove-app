import { useEffect } from 'react'

import { useIsWide } from '@/hooks/useIsWide'
import { queryClient } from '@/lib/queryClient'
import { currentAppState, onAppStateChange } from '@/platform/appState'

/** Refreshes closer together than this are skipped. */
const MIN_GAP_MS = 10_000
/** Wide windows (Mac, iPad) have no pull to refresh on the Mac, so they also poll. */
const POLL_MS = 60_000

let lastRefresh = 0

/** Refetches every query on screen, so edits made on another device show up. */
export function refreshEverything({ force = false } = {}) {
  const now = Date.now()
  if (!force && now - lastRefresh < MIN_GAP_MS) return Promise.resolve()
  lastRefresh = now
  return queryClient.invalidateQueries()
}

/**
 * Keeps data current without a pull: on coming back to the app (on a Mac,
 * when its window comes to the front), and every minute on a wide window.
 */
export function useAutoRefresh() {
  const wide = useIsWide()

  useEffect(() => {
    return onAppStateChange((state) => {
      if (state === 'active') void refreshEverything()
    })
  }, [])

  useEffect(() => {
    if (!wide) return
    const timer = setInterval(() => {
      if (currentAppState() === 'active') void refreshEverything()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [wide])
}
