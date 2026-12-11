import { processColor, type ColorValue } from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

import { viewTraits, type NativeViewHandle } from '@/platform/viewTraits'

export type KeyboardDismissMode = 'none' | 'on-drag' | 'interactive'

export type ScrollTraits = {
  /** Whether dragging puts the keyboard away. Defaults to `on-drag`. */
  keyboardDismissMode?: KeyboardDismissMode
  /** Adds pull to refresh. iOS only: Android and the Mac have no gesture for it here. */
  onRefresh?: () => void
  /** Keeps the spinner showing. Set it false when the refresh is done. */
  refreshing?: boolean
  /** Moves the spinner down, below a header drawn over the top of the list. */
  refreshOffset?: number
  refreshTint?: ColorValue
}

const MODES = { none: 'none', 'on-drag': 'ondrag', interactive: 'interactive' } as const

/**
 * Applies keyboard dismissal and pull to refresh to the scroll view or list
 * behind `ref`. The kit's `Scroll` uses it; call it yourself with the ref of
 * a `List`. (A `List` has its own `refreshControl` prop; use that there.)
 */
export function useScrollTraits(
  ref: RefObject<NativeViewHandle | null>,
  { keyboardDismissMode = 'on-drag', onRefresh, refreshing = false, refreshOffset = 0, refreshTint }: ScrollTraits,
) {
  const latest = useRef(onRefresh)
  latest.current = onRefresh
  const refreshable = onRefresh !== undefined
  const tint = refreshTint === undefined ? 0 : processColor(refreshTint)

  useLayoutEffect(() => {
    const view = ref.current
    if (!view) return
    try {
      viewTraits.setKeyboardDismiss(view, MODES[keyboardDismissMode])
    } catch {
      // The keyboard stays until the field gives up focus.
    }
  }, [ref, keyboardDismissMode])

  useLayoutEffect(() => {
    const view = ref.current
    if (!view || !refreshable) return
    try {
      viewTraits.setOnRefresh(view, refreshOffset, tint, () => latest.current?.())
    } catch {
      return
    }
    return () => {
      try {
        viewTraits.setOnRefresh(view, 0, 0, undefined)
      } catch {
        // The view is already gone.
      }
    }
  }, [ref, refreshable, refreshOffset, tint])

  useEffect(() => {
    const view = ref.current
    if (!view || !refreshable || refreshing) return
    try {
      viewTraits.endRefreshing(view)
    } catch {
      // Nothing was spinning.
    }
  }, [ref, refreshable, refreshing])
}
