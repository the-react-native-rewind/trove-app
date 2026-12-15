import { useKeyboardInset, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Divider } from './Divider'
import { Header } from './Header'
import { Scroll } from './Scroll'

export type StackScreenProps = {
  title: string
  children?: ReactNode
  /** Pinned below the scrolling content, above the keyboard. */
  footer?: ReactNode
  headerRight?: ReactNode
}

/** A pushed screen: header, scrolling body, optional pinned footer. */
export function StackScreen({ title, children, footer, headerRight }: StackScreenProps) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()

  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <Header title={title} right={headerRight} />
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
  )
}
