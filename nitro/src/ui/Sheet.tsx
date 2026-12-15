import { useNavigation } from '@react-navigation/core'
import { Platform } from 'nitro-ui-core'
import type { StackNavigationOptions } from 'nitro-ui-navigation'
import { useKeyboardInset, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

import { useNav } from '@/nav/navigation'
import { useWindowSize } from '@/platform/window'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Icon } from './Icon'
import { Pressable } from './Pressable'
import { Scroll } from './Scroll'
import { InSheetContext } from './sheetContext'
import { Text } from './Text'

export type SheetProps = {
  title: string
  children?: ReactNode
  /** Shown in the title row, between the title and the close button. */
  headerCenter?: ReactNode
  /** Pinned below the scrolling content, above the keyboard. */
  footer?: ReactNode
  /** Overrides the default, which dismisses the sheet. */
  onClose?: () => void
}

/**
 * The body of a route presented as a native sheet: a title row with a close
 * button, scrolling content, and an optional pinned footer.
 *
 * The Expo app drew its own dimmed backdrop and slide animation for these
 * routes. Here the platform presents the sheet, so this is only the content.
 * The sheet is as tall as what it holds, up to the full height, where the
 * content scrolls.
 */
export function Sheet({ title, children, headerCenter, footer, onClose }: SheetProps) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const scrollTop = spacing.lg
  const scrollBottom = footer ? spacing.lg : spacing.xxl + insets.bottom + keyboard
  // With the keyboard up the footer rests a little above it. Flush against it,
  // the keyboard's rounded top edge covers the bottom of a button.
  const footerBottom =
    keyboard > 0 ? insets.bottom + keyboard + spacing.md : Math.max(insets.bottom, spacing.md)
  const fitHeight = useFitSheetHeight(scrollTop + scrollBottom)

  return (
    <InSheetContext.Provider value={true}>
      <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
        <View
          ref={fitHeight.header}
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          }}
        >
          <Text variant="sectionHeading">{title}</Text>
          {headerCenter ? (
            <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{headerCenter}</View>
          ) : null}
          <Pressable
            onPress={onClose ?? (() => nav.back())}
            layout={{
              width: 36,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="close" size={26} color={colors.inkSoft} />
          </Pressable>
        </View>
        <Scroll
          contentLayout={{ paddingHorizontal: spacing.lg, paddingTop: scrollTop, paddingBottom: scrollBottom }}
        >
          <View ref={fitHeight.content} layout={{ gap: spacing.xl }}>
            {children}
          </View>
        </Scroll>
        {footer ? (
          <View
            ref={fitHeight.footer}
            layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: footerBottom }}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </InSheetContext.Provider>
  )
}

/**
 * Sizes the native sheet to its header, content and footer, plus `scrollPadding`.
 * Attach whichever of the three refs the sheet has.
 *
 * NitroUI sheets rest at fixed heights only (patched here to take points, see
 * patches/). Layout runs before layout effects, so the height is measured and
 * set before the sheet is first drawn, and again whenever the content changes.
 *
 * Lay the sheet out with the safe area and keyboard insets as usual. On iOS a
 * custom sheet height counts only what sits above the sheet's bottom safe
 * area, and UIKit adds that area on top. While the keyboard is up it adds the
 * keyboard's full height as well, the part over the safe area included, which
 * NitroUI's keyboard inset leaves out. So all of that is left out of the
 * height asked for there. (Measured on iOS 27.3: a 348-point request came out
 * 710 points tall with a 294-point inset and a 34-point safe area.)
 */
export function useFitSheetHeight(scrollPadding: number) {
  const navigation = useNavigation()
  const header = useRef<ViewRef | null>(null)
  const content = useRef<ViewRef | null>(null)
  const footer = useRef<ViewRef | null>(null)
  const applied = useRef(0)
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const keyboardHeight = keyboard > 0 ? keyboard + insets.bottom : 0
  const addedByUIKit = Platform.OS === 'ios' ? insets.bottom + keyboardHeight : 0
  // Text wraps to the sheet's width, which is final once the sheet is shown:
  // a size change re-renders, which measures again.
  useWindowSize()

  useLayoutEffect(() => {
    const measured = [header, content, footer].reduce((sum, ref) => sum + (ref.current?.getFrame().height ?? 0), 0)
    const height = Math.ceil(measured + scrollPadding - addedByUIKit)
    // Up to 1 would read as a fraction of the screen.
    if (height <= 1 || Math.abs(height - applied.current) < 1) return
    applied.current = height
    const options: StackNavigationOptions = { sheetAllowedDetents: [height] }
    navigation.setOptions(options)
  })

  return { header, content, footer }
}
