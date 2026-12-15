import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { useNav } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Icon } from './Icon'
import { Pressable } from './Pressable'
import { Text } from './Text'

export type HeaderProps = {
  title: string
  /** Shown at the trailing edge, such as an action button. */
  right?: ReactNode
  /** Overrides the default: go back, or go home when there is nothing behind. */
  onBack?: () => void
  /** Pad for the status bar. Turn off inside a sheet. */
  safeTop?: boolean
}

/**
 * The header for pushed screens: a back chevron and the title in Fraunces.
 *
 * It is drawn in the page rather than using the native navigation bar, whose
 * title font and buttons NitroUI 0.2.1 cannot customise.
 */
export function Header({ title, right, onBack, safeTop = true }: HeaderProps) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const canGoBack = nav.canGoBack()

  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: safeTop ? insets.top : 0,
        paddingHorizontal: spacing.sm,
        minHeight: (safeTop ? insets.top : 0) + 48,
      }}
      style={{ background: colors.paper }}
    >
      <Pressable
        onPress={onBack ?? (() => (canGoBack ? nav.back() : nav.home()))}
        layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name={canGoBack ? 'chevron-back' : 'close'} size={24} color={colors.ink} />
      </Pressable>
      <View layout={{ flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm }}>
        <Text font="Fraunces_600SemiBold" size={18} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View layout={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>{right}</View>
    </View>
  )
}
