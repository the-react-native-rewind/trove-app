import { View } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { colors, spacing } from '@/theme/tokens'

import { Icon, type IconName } from './Icon'
import { Text } from './Text'

export function EmptyState({
  icon = 'leaf-outline',
  title,
  body,
  layout,
}: {
  icon?: IconName
  title: string
  body: string
  /** Fills its parent by default. Inside scrolling content, pass a `minHeight` instead. */
  layout?: ComponentProps<typeof View>['layout']
}) {
  return (
    <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm, ...layout }}>
      <View
        layout={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }}
        style={{ background: colors.brandSoft, cornerRadius: 32 }}
      >
        <Icon name={icon} size={28} color={colors.brand} />
      </View>
      <Text variant="sectionHeading" center>
        {title}
      </Text>
      <Text variant="body" color={colors.inkSoft} center layout={{ maxWidth: 280 }}>
        {body}
      </Text>
    </View>
  )
}
