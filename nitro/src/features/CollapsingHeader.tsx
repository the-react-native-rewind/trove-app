// Ported from src/components/CollapsingHeader.tsx.
//
// Dropped: the collapse. NitroUI 0.2.1 has no scroll events, so nothing can
// follow the list's offset. The header is fixed and always shows what the
// original shows at rest: the whole header, open.
//
// Because a fixed header never leaves, it sits in the normal flow above the
// list instead of floating over it. That removes the need to measure it
// (NitroUI has no onLayout either), so `contentOffset` is 0: a caller that
// still pads its list by it adds nothing. The translucent status-bar strip
// and the fade under it only showed while the header was hidden, so they are
// gone too.
//
// The exported names and props are unchanged. The ones that only fed the
// scroll animation are accepted and ignored.

import { View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { colors } from '@/theme/tokens'

/** What React Native's `pointerEvents` took. Kept so callers pass it through. */
export type HeaderPointerEvents = 'auto' | 'none' | 'box-none' | 'box-only'

const fixedHeader: {
  animatedStyle: object
  /** Space the list reserves for the header. None: the header is in the flow. */
  contentOffset: number
  pointerEvents: HeaderPointerEvents
  onLayout: () => void
  onScroll: () => void
  onScrollOffsetChange: (y: number) => void
} = {
  animatedStyle: {},
  contentOffset: 0,
  pointerEvents: 'box-none',
  onLayout: () => {},
  onScroll: () => {},
  onScrollOffsetChange: () => {},
}

/**
 * The state of a screen header that, in the Expo app, hid on the way down a
 * list and came back on the way up. Here it never hides, so the state is
 * constant. The arguments are kept for callers and unused.
 */
export function useCollapsingHeader(_topInset: number, _estimate = 112, _pinned = false) {
  return fixedHeader
}

export function CollapsingScreenHeader({
  topInset,
  children,
}: {
  topInset: number
  onLayout?: () => void
  animatedStyle?: object
  pointerEvents?: HeaderPointerEvents
  children: ReactNode
}) {
  return (
    <View layout={{ paddingTop: topInset }} style={{ background: colors.paper }}>
      {children}
    </View>
  )
}
