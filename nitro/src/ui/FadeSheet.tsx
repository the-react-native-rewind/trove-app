import { AnimationCurve, useKeyboardInset, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { dismissKeyboard } from '@/nav/navigation'
import { spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { afterAnimation, onNextFrame } from './animation'
import { Overlay } from './Overlay'
import { Pressable } from './Pressable'
import { Scroll } from './Scroll'
import { floatingShadow } from './shadows'

type ViewProps = ComponentProps<typeof View>

/** True inside a `wide` FadeSheet, where the sheet is a centred card. */
const WideSheetContext = createContext(false)

/**
 * Padding under sheet content: the home-indicator inset, or a small gap. A
 * centred card is clear of the home indicator, so it only gets the gap.
 */
export function useSheetBottomInset() {
  const insets = useSafeAreaInsets()
  const wide = useContext(WideSheetContext)
  return wide ? spacing.lg : Math.max(insets.bottom, spacing.lg)
}

const ALL_CORNERS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const

/**
 * Sheet surface that keeps one bottom inset, including under the home indicator.
 *
 * Inside a `wide` FadeSheet it is a card: every corner takes the surface's
 * corner radius and it casts the floating shadow.
 */
export function SheetBottom({
  layout,
  style,
  children,
}: {
  layout?: ViewProps['layout']
  style?: ViewProps['style']
  children: ReactNode
}) {
  const paddingBottom = useSheetBottomInset()
  const wide = useContext(WideSheetContext)
  return (
    <View
      layout={{ ...layout, paddingBottom }}
      style={wide ? { ...style, maskedCorners: [...ALL_CORNERS], boxShadow: floatingShadow } : style}
    >
      {children}
    </View>
  )
}

const SLIDE = 420
// A centred card only settles into place.
const SLIDE_WIDE = 28
// Space kept clear around a centred card.
const WIDE_MARGIN = 24
const WIDE_MAX_WIDTH = 480

// The two views are created hidden, so no frame shows the sheet open before
// it slides in. The animations then move them, and these never change, so a
// re-render does not put the views back. The backdrop changes only with the
// light or dark setting.
const backdropHidden = (colors: Palette) => ({ background: colors.scrim, opacity: 0 }) as const
const sheetHidden = { translateY: SLIDE } as const
const cardHidden = { translateY: SLIDE_WIDE } as const

/**
 * A sheet over a dimmed backdrop, inside the current screen. The backdrop
 * fades and only the sheet moves. Tapping the backdrop calls `onClose`.
 *
 * The animations run natively on the two views, so opening and closing cause
 * no re-renders beyond mounting and unmounting.
 *
 * With `wide` (tablet and desktop windows) the sheet is a card in the middle
 * of the window instead of a panel along its bottom edge.
 */
export function FadeSheet({
  visible,
  wide = false,
  wideMaxWidth = WIDE_MAX_WIDTH,
  scroll = false,
  onClose,
  onClosed,
  children,
}: {
  visible: boolean
  /** Show a centred card instead of a bottom sheet. */
  wide?: boolean
  /** The widest the centred card gets. Defaults to 480; `null` lets it fill the window. */
  wideMaxWidth?: number | null
  /** Scroll the sheet when its content is taller than the space above the keyboard. */
  scroll?: boolean
  onClose: () => void
  /** Fires after the close animation, once the sheet is gone. */
  onClosed?: () => void
  children: ReactNode
}) {
  const [rendered, setRendered] = useState(visible)
  if (visible && !rendered) setRendered(true)

  if (!rendered) return null
  return (
    <Overlay>
      <SheetLayer
        visible={visible}
        wide={wide}
        wideMaxWidth={wideMaxWidth}
        scroll={scroll}
        onClose={onClose}
        onHidden={() => {
          setRendered(false)
          onClosed?.()
        }}
      >
        {children}
      </SheetLayer>
    </Overlay>
  )
}

function SheetLayer({
  visible,
  wide,
  wideMaxWidth,
  scroll,
  onClose,
  onHidden,
  children,
}: {
  visible: boolean
  wide: boolean
  wideMaxWidth: number | null
  scroll: boolean
  onClose: () => void
  onHidden: () => void
  children: ReactNode
}) {
  const colors = useColors()
  const backdropStyle = useMemo(() => backdropHidden(colors), [colors])
  const keyboard = useKeyboardInset()
  const insets = useSafeAreaInsets()
  const backdrop = useRef<ViewRef | null>(null)
  const sheet = useRef<ViewRef | null>(null)
  const onHiddenRef = useRef(onHidden)
  onHiddenRef.current = onHidden
  // The hidden style is the one the view was created with. It must not change
  // while the sheet is up, even if the window is resized across the breakpoint.
  const [hidden] = useState(() => (wide ? cardHidden : sheetHidden))
  const slide = hidden.translateY

  useEffect(() => {
    const dim = backdrop.current
    const panel = sheet.current
    if (dim === null || panel === null) return

    if (visible) {
      // A keyboard left up by the screen behind would cover the sheet. A
      // field inside the sheet that wants focus takes it on the next frame.
      dismissKeyboard()
      dim.animate(0.28, AnimationCurve.EaseOut, () => {
        dim.opacity = 1
      }).startAnimation()
      panel.animate(0.28, AnimationCurve.EaseOut, () => panel.setTranslation(0, 0, 0)).startAnimation()
      return
    }

    // The close waits a frame, so work started by the same tap does not eat it.
    let cancelHidden: (() => void) | undefined
    const cancelStart = onNextFrame(() => {
      dim.animate(0.2, AnimationCurve.EaseIn, () => {
        dim.opacity = 0
      }).startAnimation()
      panel.animate(0.2, AnimationCurve.EaseIn, () => panel.setTranslation(0, slide, 0)).startAnimation()
      cancelHidden = afterAnimation(0.2, () => onHiddenRef.current())
    })
    return () => {
      cancelStart()
      cancelHidden?.()
    }
  }, [visible, slide])

  return (
    <View
      isUserInteractionEnabled={visible}
      layout={
        wide
          ? {
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              justifyContent: 'center',
              paddingHorizontal: WIDE_MARGIN,
              paddingTop: WIDE_MARGIN,
              // The keyboard inset is measured from the safe area, which this
              // layer does not pad for.
              paddingBottom: WIDE_MARGIN + (keyboard > 0 ? keyboard + insets.bottom : 0),
            }
          : { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' }
      }
    >
      <Pressable
        ref={backdrop}
        feedback="none"
        onPress={onClose}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={backdropStyle}
      />
      <View
        ref={sheet}
        layout={
          wide
            ? // As wide as the card, so a tap beside it lands on the backdrop.
              { width: '100%', maxWidth: wideMaxWidth ?? undefined, alignSelf: 'center', maxHeight: '100%' }
            : { paddingBottom: keyboard, maxHeight: '100%' }
        }
        style={hidden}
      >
        <WideSheetContext.Provider value={wide}>
          {scroll ? (
            <Scroll
              layout={{ flex: 0, flexShrink: 1, maxHeight: '100%' }}
              contentLayout={{ paddingTop: wide ? 0 : insets.top }}
            >
              {children}
            </Scroll>
          ) : (
            children
          )}
        </WideSheetContext.Provider>
      </View>
    </View>
  )
}
