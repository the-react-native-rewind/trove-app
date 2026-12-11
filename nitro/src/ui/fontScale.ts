// The system text size setting (Settings > Display & Brightness > Text Size
// on iOS, Font size on Android) as a multiplier. React Native scales text by
// it on its own; NitroUI 0.6.0 does not, so the kit's Text and Icon do.

import { useSyncExternalStore } from 'react'

import { viewTraits } from '@/platform/viewTraits'

/**
 * The largest accessibility sizes go past 3x, which would overflow rows and
 * fields that have a fixed height. Text stops growing at twice its size.
 */
const MAX_SCALE = 2

function clamp(scale: number) {
  return Number.isFinite(scale) && scale > 0 ? Math.min(scale, MAX_SCALE) : 1
}

function read() {
  try {
    return clamp(viewTraits.fontScale())
  } catch {
    return 1
  }
}

let current = read()
const listeners = new Set<() => void>()
let watching = false

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!watching) {
    watching = true
    try {
      viewTraits.setOnFontScaleChange((scale) => {
        const next = clamp(scale)
        if (next === current) return
        current = next
        listeners.forEach((notify) => notify())
      })
    } catch {
      // Text keeps the size it started with.
    }
    // The setting may have changed between the first read and now.
    const latest = read()
    if (latest !== current) {
      current = latest
      queueMicrotask(() => listeners.forEach((notify) => notify()))
    }
  }
  return () => {
    listeners.delete(listener)
  }
}

const snapshot = () => current

/** The text size multiplier, and a re-render when the user changes it. */
export function useFontScale() {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
