import { playActionSpark } from '@/lib/celebration'

// Tiny singleton so data-layer mutations can fire the action celebration
// without threading React context through everything.
type Handler = () => void

let handler: Handler | null = null

export function registerCelebrate(fn: Handler | null) {
  handler = fn
}

/** An action moved from open to done. Never call this when reopening. */
export function celebrate() {
  playActionSpark()
  handler?.()
}
