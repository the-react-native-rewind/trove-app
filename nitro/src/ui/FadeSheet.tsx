import { AnimationCurve, useKeyboardInset, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { spacing } from '@/theme/tokens'

import { Overlay } from './Overlay'
import { Pressable } from './Pressable'
import { Scroll } from './Scroll'

type ViewProps = ComponentProps<typeof View>

/** Padding under sheet content: the home-indicator inset, or a small gap. */
export function useSheetBottomInset() {
  const insets = useSafeAreaInsets()
  return Math.max(insets.bottom, spacing.lg)
}

/** Sheet surface that keeps one bottom inset, including under the home indicator. */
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
  return (
    <View layout={{ ...layout, paddingBottom }} style={style}>
      {children}
    </View>
  )
}

const SLIDE = 420

/**
 * A sheet over a dimmed backdrop, inside the current screen. The backdrop
 * fades and only the sheet moves. Tapping the backdrop calls `onClose`.
 *
 * The animations run natively on the two views, so opening and closing cause
 * no re-renders beyond mounting and unmounting.
 */
export function FadeSheet({
  visible,
  scroll = false,
  onClose,
  onClosed,
  children,
}: {
  visible: boolean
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
  scroll,
  onClose,
  onHidden,
  children,
}: {
  visible: boolean
  scroll: boolean
  onClose: () => void
  onHidden: () => void
  children: ReactNode
}) {
  const keyboard = useKeyboardInset()
  const insets = useSafeAreaInsets()
  const backdrop = useRef<ViewRef | null>(null)
  const sheet = useRef<ViewRef | null>(null)
  const onHiddenRef = useRef(onHidden)
  onHiddenRef.current = onHidden
  const mounted = useRef(false)

  useEffect(() => {
    const dim = backdrop.current
    const panel = sheet.current
    if (dim === null || panel === null) return

    if (visible) {
      if (!mounted.current) {
        dim.opacity = 0
        panel.setTranslation(0, SLIDE, 0)
      }
      mounted.current = true
      dim.animate(0.28, AnimationCurve.EaseOut, () => {
        dim.opacity = 1
      }).startAnimation()
      panel.animate(0.28, AnimationCurve.EaseOut, () => panel.setTranslation(0, 0, 0)).startAnimation()
      return
    }

    dim.animate(0.2, AnimationCurve.EaseIn, () => {
      dim.opacity = 0
    }).startAnimation()
    panel.animate(0.2, AnimationCurve.EaseIn, () => panel.setTranslation(0, SLIDE, 0)).startAnimation()
    // NitroUI animations report no completion (upstream issue #815).
    const timer = setTimeout(() => onHiddenRef.current(), 210)
    return () => clearTimeout(timer)
  }, [visible])

  return (
    <View
      isUserInteractionEnabled={visible}
      layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' }}
    >
      <Pressable
        ref={backdrop}
        feedback="none"
        onPress={onClose}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        style={{ background: 'rgba(43, 38, 32, 0.45)' }}
      />
      <View ref={sheet} layout={{ paddingBottom: keyboard, maxHeight: '100%' }}>
        {scroll ? (
          <Scroll layout={{ flex: 0, flexShrink: 1, maxHeight: '100%' }} contentLayout={{ paddingTop: insets.top }}>
            {children}
          </Scroll>
        ) : (
          children
        )}
      </View>
    </View>
  )
}
