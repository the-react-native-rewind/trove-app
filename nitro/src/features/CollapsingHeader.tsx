// Ported from src/components/CollapsingHeader.tsx.
//
// Changed:
// - The header is moved by its view ref from the list's `onScroll` (NitroUI
//   0.4.0 and later report the offset), not by a Reanimated worklet.
//   JavaScript sees every scroll event, so the work per event is a comparison
//   and, rarely, one animation.
// - NitroUI has no onLayout. The header measures itself after each render and
//   the list's top padding follows that height.
// - Draw order is child order: put `CollapsingScreenHeader` after the list in
//   the parent so it floats over the rows.
// - The status-bar strip and the fade under it are drawn with plain views and
//   opacity, as the Expo app did.

import { AnimationCurve, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

import { headerHiddenAfterScroll } from '@/lib/headerScroll'
import { useColors } from '@/theme/useColors'

/** What React Native's `pointerEvents` took. Kept so callers pass it through. */
export type HeaderPointerEvents = 'auto' | 'none' | 'box-none' | 'box-only'

const MOVE_SECONDS = 0.22

export type CollapsingHeader = {
  /** Attach to the header view. `CollapsingScreenHeader` does it. */
  header: RefObject<ViewRef | null>
  /** Space the list reserves so the first row starts below the header. */
  contentOffset: number
  /** False while the header is hidden, so taps reach the rows under it. */
  interactive: boolean
  pointerEvents: HeaderPointerEvents
  /** Reads the header's height. `CollapsingScreenHeader` calls it after each render. */
  measure: () => void
  /** Pass to the list's `onScroll`. */
  onScroll: (event: { contentOffset: { y: number } }) => void
  /** For lists that report the offset themselves. */
  onScrollOffsetChange: (y: number) => void
}

/**
 * Hides a list header on the way down and brings it back on the way up.
 * The header sits over the list, so hiding it reveals rows that were
 * already underneath. List padding stays constant, so rows do not jump.
 */
export function useCollapsingHeader(topInset: number, estimate = 112, pinned = false): CollapsingHeader {
  // The header spans the status bar too, so its height (and the distance it
  // travels to hide) includes the top inset.
  const full = estimate + topInset
  const header = useRef<ViewRef | null>(null)
  // The view last placed. A header that remounts (leaving selection mode, say)
  // is a new view and has to be put where the state says.
  const placed = useRef<ViewRef | null>(null)
  const height = useRef(full)
  const hidden = useRef(false)
  const lastY = useRef(0)
  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned
  const [blockHeight, setBlockHeight] = useState(full)
  const [interactive, setInteractive] = useState(true)

  // Built once: the list keeps the same scroll handler for its whole life.
  const handlers = useRef<Pick<CollapsingHeader, 'measure' | 'onScroll' | 'onScrollOffsetChange'> & {
    reveal: (nextHidden: boolean) => void
  }>(null)
  if (handlers.current === null) {
    const reveal = (nextHidden: boolean) => {
      hidden.current = nextHidden
      const view = header.current
      if (view) {
        view
          .animate(MOVE_SECONDS, AnimationCurve.EaseOut, () => {
            view.setTranslation(0, nextHidden ? -height.current : 0, 0)
          })
          .startAnimation()
      }
      setInteractive(!nextHidden)
    }
    const onScrollOffsetChange = (y: number) => {
      if (pinnedRef.current) {
        lastY.current = y
        if (hidden.current) reveal(false)
        return
      }
      const next = headerHiddenAfterScroll({
        y,
        previousY: lastY.current,
        hidden: hidden.current,
        headerHeight: height.current,
      })
      lastY.current = y
      if (next !== null) reveal(next)
    }
    handlers.current = {
      reveal,
      onScrollOffsetChange,
      onScroll: (event) => onScrollOffsetChange(event.contentOffset.y),
      measure: () => {
        const view = header.current
        if (!view) return
        if (view !== placed.current) {
          placed.current = view
          view.setTranslation(0, hidden.current ? -height.current : 0, 0)
        }
        const next = view.getFrame().height
        if (next <= 0 || Math.abs(next - height.current) < 0.5) return
        height.current = next
        // A hidden header stays fully out of view at its new height.
        if (hidden.current && !pinnedRef.current) view.setTranslation(0, -next, 0)
        setBlockHeight(next)
      },
    }
  }

  useEffect(() => {
    if (pinned && hidden.current) handlers.current?.reveal(false)
  }, [pinned])

  const { measure, onScroll, onScrollOffsetChange } = handlers.current
  return {
    header,
    contentOffset: blockHeight,
    interactive,
    pointerEvents: interactive ? 'box-none' : 'none',
    measure,
    onScroll,
    onScrollOffsetChange,
  }
}

const FADE_HEIGHT = 18
const FADE_BANDS = 10
// The status-bar strip stays partly see-through, so rows ghost behind it
// rather than vanishing.
const SCRIM_ALPHA = 0.72

/**
 * The header drawn over the top of a list. With `collapse` it slides away as
 * the list scrolls down; without it, it stays put.
 */
export function CollapsingScreenHeader({
  topInset,
  collapse,
  children,
}: {
  topInset: number
  collapse?: CollapsingHeader
  children: ReactNode
}) {
  const colors = useColors()
  useLayoutEffect(() => {
    collapse?.measure()
  })

  if (!collapse) {
    return (
      <View layout={{ paddingTop: topInset }} style={{ background: colors.paper }}>
        {children}
      </View>
    )
  }

  return (
    <>
      <View
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: 0, left: 0, right: 0, height: topInset }}
        style={{ background: colors.paper, opacity: SCRIM_ALPHA }}
      />
      <View
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', top: topInset, left: 0, right: 0, height: FADE_HEIGHT }}
      >
        {Array.from({ length: FADE_BANDS }).map((_, i) => (
          <View
            key={i}
            layout={{ flex: 1 }}
            style={{ background: colors.paper, opacity: SCRIM_ALPHA * (1 - i / FADE_BANDS) }}
          />
        ))}
      </View>
      <View
        ref={collapse.header}
        isUserInteractionEnabled={collapse.interactive}
        layout={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: topInset }}
        style={{ background: colors.paper }}
      >
        {children}
      </View>
    </>
  )
}
