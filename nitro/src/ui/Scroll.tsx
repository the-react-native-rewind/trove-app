import { ScrollView, ScrollViewContent } from 'nitro-ui-renderer'
import { useRef, type ComponentProps, type ReactNode, type RefObject } from 'react'

import { useScrollTraits, type ScrollTraits } from './scrollTraits'

type ContentProps = ComponentProps<typeof ScrollViewContent>
type ScrollProps = ComponentProps<typeof ScrollView>
export type NativeScroll = NonNullable<Parameters<Extract<NonNullable<ScrollProps['ref']>, (...args: never[]) => unknown>>[0]>

export type ScrollViewProps = ScrollTraits & {
  children?: ReactNode
  /** Layout of the scrolling content: padding, gap and so on. */
  contentLayout?: ContentProps['layout']
  /** Layout of the scroll view itself. It fills its parent by default. */
  layout?: ScrollProps['layout']
  style?: ScrollProps['style']
  showsIndicator?: boolean
  /** Called as the content moves, with its offset in points. */
  onScroll?: ScrollProps['onScroll']
  /**
   * iOS: whether the safe area is added to the content's insets. Use 'never'
   * when the content pads for it, such as a list under a floating header.
   */
  contentInsetAdjustmentBehavior?: ScrollProps['contentInsetAdjustmentBehavior']
  /** Receives the native scroll view, for `viewTraits.scrollToEnd`. */
  scrollRef?: RefObject<NativeScroll | null>
}

/**
 * A vertical scroll view. Pairs NitroUI's ScrollView with its required content view.
 *
 * Dragging it puts the keyboard away unless `keyboardDismissMode` says
 * otherwise, and `onRefresh` adds pull to refresh (see `scrollTraits`).
 */
export function Scroll({
  children,
  contentLayout,
  layout,
  style,
  showsIndicator = false,
  onScroll,
  contentInsetAdjustmentBehavior,
  keyboardDismissMode,
  onRefresh,
  refreshing,
  refreshOffset,
  refreshTint,
  scrollRef,
}: ScrollViewProps) {
  const own = useRef<NativeScroll | null>(null)
  const native = scrollRef ?? own
  useScrollTraits(native, { keyboardDismissMode, onRefresh, refreshing, refreshOffset, refreshTint })
  return (
    <ScrollView
      ref={native}
      layout={layout}
      style={style}
      showsVerticalScrollIndicator={showsIndicator}
      onScroll={onScroll}
      contentInsetAdjustmentBehavior={contentInsetAdjustmentBehavior}
    >
      <ScrollViewContent layout={contentLayout}>{children}</ScrollViewContent>
    </ScrollView>
  )
}
