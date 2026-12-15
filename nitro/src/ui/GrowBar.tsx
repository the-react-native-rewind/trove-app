// A horizontal bar whose fill grows from the left to a share of the track,
// animating when it mounts and whenever the share changes.
//
// NitroUI cannot animate a width. The fill is laid out as wide as the track
// and slid in from the left behind the track's clip, so what shows is the
// share it has reached. Its rounded end stays round, which a scale would not
// keep.

import { AnimationCurve, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useRef, type ComponentProps } from 'react'

import { useWindowSize } from '@/platform/window'
import { useColors } from '@/theme/useColors'

import { afterAnimation, onNextFrame } from './animation'

// The moving view is created clear, with a style that never changes, and is
// shown once it has been put at the empty end of the track.
const HIDDEN = { opacity: 0 }

export type GrowBarProps = {
  /** How full the bar is, from 0 to 1. */
  fraction: number
  color?: string
  trackColor?: string
  height?: number
  /** Milliseconds to wait before each move, counted from the next frame. */
  delay?: number
  /** Milliseconds a move takes. */
  duration?: number
  /** Added to the track's layout. It stretches across its parent by default. */
  layout?: ComponentProps<typeof View>['layout']
}

export function GrowBar({
  fraction,
  color: colorProp,
  trackColor: trackColorProp,
  height = 8,
  delay = 0,
  duration = 650,
  layout,
}: GrowBarProps) {
  const colors = useColors()
  const color = colorProp ?? colors.brand
  const trackColor = trackColorProp ?? colors.hairline
  const track = useRef<ViewRef | null>(null)
  const fill = useRef<ViewRef | null>(null)
  const target = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0
  // The share the fill shows, or is on its way to.
  const share = useRef(0)
  // The track width the fill was last placed against. 0 until it has been.
  const placed = useRef(0)
  // A resized window changes the track's width without rendering this again.
  useWindowSize()

  /** Puts the fill at its share of a track it has not been placed against. Returns the track's width. */
  function place(): number {
    const view = fill.current
    const width = track.current?.getFrame().width ?? 0
    if (view === null || width <= 0 || width === placed.current) return width
    const first = placed.current === 0
    placed.current = width
    view.setTranslation(-(1 - share.current) * width, 0, 0)
    if (first) view.opacity = 1
    return width
  }

  // NitroUI has no onLayout. The track is measured after each render, so the
  // fill is in place before it is drawn and follows a track that changes size.
  useLayoutEffect(() => {
    place()
  })

  useEffect(() => {
    const seconds = duration / 1000
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelSettle: (() => void) | undefined

    const play = () => {
      timer = undefined
      const view = fill.current
      // The first commit can land before the track has its size.
      const width = place()
      share.current = target
      // Still no size: the next render places the fill at its share.
      if (view === null || width <= 0) return
      // Set outright once the move should be over, in case it was cut short.
      cancelSettle = afterAnimation(seconds, () => {
        const now = track.current?.getFrame().width ?? 0
        if (now <= 0) return
        placed.current = now
        view.setTranslation(-(1 - target) * now, 0, 0)
      })
      view
        .animate(seconds, AnimationCurve.EaseInOut, () => view.setTranslation(-(1 - target) * width, 0, 0))
        .startAnimation()
    }
    const cancelFrame = onNextFrame(() => {
      if (delay > 0) timer = setTimeout(play, delay)
      else play()
    })

    return () => {
      cancelFrame()
      if (timer !== undefined) clearTimeout(timer)
      cancelSettle?.()
    }
  }, [target, delay, duration])

  return (
    <View
      ref={track}
      layout={{ height, overflow: 'hidden', alignSelf: 'stretch', ...layout }}
      style={{ background: trackColor, cornerRadius: height }}
    >
      <View ref={fill} layout={{ width: '100%', height }} style={HIDDEN}>
        <View layout={{ height }} style={{ background: color, cornerRadius: height }} />
      </View>
    </View>
  )
}
