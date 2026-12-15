import { View } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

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
  /** Grows to fill a parent that has a height, and centres itself in it. */
  layout?: ComponentProps<typeof View>['layout']
}) {
  const colors = useColors()
  return (
    <View
      layout={{
        // Grow, with the content as the starting size. `flex: 1` starts from
        // nothing, so in a parent sized by its content (a list row, a scroll
        // view) the block collapsed and its text was clipped.
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xl,
        gap: spacing.sm,
        ...layout,
      }}
    >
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
