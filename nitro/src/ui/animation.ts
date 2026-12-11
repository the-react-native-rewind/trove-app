// Timing for views that slide or fade in and out natively.
//
// JavaScript runs on the main thread. An animation started while that thread
// is busy, such as a screen mounting behind a closing drawer, does not reach
// the display until the work ends. A timer set next to it keeps counting and
// can come due first, so the view is removed before it was seen to move.
// NitroUI animations report no completion (upstream issue #815), so the wait
// is counted from a frame instead.

/**
 * Calls `fn` on the next frame, which is the first moment the main thread is
 * free to draw. Returns a function that cancels the call.
 */
export function onNextFrame(fn: () => void): () => void {
  const frame = requestAnimationFrame(() => fn())
  return () => cancelAnimationFrame(frame)
}

/**
 * Calls `fn` once an animation of `seconds`, started in this turn, has
 * played. Returns a function that cancels the call.
 */
export function afterAnimation(seconds: number, fn: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  // The animation is on screen by the frame after it was started.
  const cancelFrame = onNextFrame(() => {
    timer = setTimeout(fn, seconds * 1000 + 10)
  })
  return () => {
    cancelFrame()
    if (timer !== undefined) clearTimeout(timer)
  }
}
