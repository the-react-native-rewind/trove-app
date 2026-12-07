import { useKeyboardInset, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { useNav } from '@/nav/navigation'
import { colors, spacing } from '@/theme/tokens'

import { Divider } from './Divider'
import { Icon } from './Icon'
import { Pressable } from './Pressable'
import { Scroll } from './Scroll'
import { InSheetContext } from './sheetContext'
import { Text } from './Text'

export type SheetProps = {
  title: string
  children?: ReactNode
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
 */
export function Sheet({ title, children, footer, onClose }: SheetProps) {
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()

  return (
    <InSheetContext.Provider value={true}>
      <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          }}
        >
          <Text variant="sectionHeading">{title}</Text>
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
          contentLayout={{
            padding: spacing.lg,
            gap: spacing.xl,
            paddingBottom: spacing.xxl + (footer ? 0 : insets.bottom + keyboard),
          }}
        >
          {children}
        </Scroll>
        {footer ? (
          <View style={{ background: colors.surface }}>
            <Divider />
            <View
              layout={{
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: Math.max(insets.bottom, spacing.md) + keyboard,
              }}
            >
              {footer}
            </View>
          </View>
        ) : null}
      </View>
    </InSheetContext.Provider>
  )
}
