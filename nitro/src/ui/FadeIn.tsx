// A view that fades in when it mounts. With `offsetY` it also rises into
// place. Stands in for Reanimated's `entering={FadeIn…}` and `FadeInDown`.
//
// The view is created hidden, through a style object that never changes, and
// the fade is started from an effect. Mounting it visible and hiding it in
// the effect would flash, and a style that changed would undo the fade on the
// next render.
//
// Not for the rows of a `List`: its cells are recycled, so a row would not
// enter again when its cell is reused. Rows in a `Scroll` are fine.

import { AnimationCurve, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

import { afterAnimation, onNextFrame } from './animation'

/** How far Reanimated's `FadeInDown` rises. Pass it as `offsetY` to match one. */
export const FADE_IN_DOWN = 25

export type FadeInProps = {
  children?: ReactNode
  /** Milliseconds to wait before the fade, counted from the first frame after mounting. */
  delay?: number
  /** Milliseconds the fade takes. */
  duration?: number
  /** Points below its place the view starts from. 0 fades without moving. */
  offsetY?: number
  /** Eases in and out by default, as Reanimated's timing does. */
  curve?: AnimationCurve
  /** False mounts the view as it is, with no fade. */
  enabled?: boolean
  layout?: ComponentProps<typeof View>['layout']
}

/**
 * Fades its children in once, when it mounts. Every prop but `layout` and
 * `children` is read at that moment: changing one later does nothing. To play
 * it again, give it a new `key`.
 *
 * A staggered group is the same component with a larger `delay` on each item.
 */
export function FadeIn({
  children,
  delay = 0,
  duration = 300,
  offsetY = 0,
  curve = AnimationCurve.EaseInOut,
  enabled = true,
  layout,
}: FadeInProps) {
  const ref = useRef<ViewRef | null>(null)
  // The style the view is created with, kept for its whole life.
  const hidden = useRef(enabled ? { opacity: 0, translateY: offsetY } : undefined).current
  const timing = useRef({ delay, duration, curve }).current

  useEffect(() => {
    const view = ref.current
    if (view === null || hidden === undefined) return
    const seconds = timing.duration / 1000
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelSettle: (() => void) | undefined

    const show = () => {
      view.opacity = 1
      view.setTranslation(0, 0, 0)
    }
    const play = () => {
      timer = undefined
      // An animation that is cut short can leave the view part-way (see the
      // dim in ./Pressable). Once it should be over, the end is set outright.
      cancelSettle = afterAnimation(seconds, show)
      view.animate(seconds, timing.curve, show).startAnimation()
    }
    // Mounting a screen keeps the main thread busy, and timers set meanwhile
    // all come due together. Counting from the first frame keeps a stagger.
    const cancelFrame = onNextFrame(() => {
      if (timing.delay > 0) timer = setTimeout(play, timing.delay)
      else play()
    })

    return () => {
      cancelFrame()
      if (timer !== undefined) clearTimeout(timer)
      cancelSettle?.()
    }
  }, [hidden, timing])

  return (
    <View ref={ref} layout={layout} style={hidden}>
      {children}
    </View>
  )
}
