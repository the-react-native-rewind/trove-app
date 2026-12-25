import { View } from 'nitro-ui-renderer'

import { medalTitle, type Medal } from '@/lib/medals'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'

function medalIcon(medal: Medal): 'medal' | 'sunny' | 'moon' {
  if (medal.kind === 'morning') return 'sunny'
  if (medal.kind === 'evening') return 'moon'
  return 'medal'
}

/** Compact medals for the day. Renders nothing when none are earned. */
export function DayMedalStrip({
  medals,
  wide = false,
  padded = true,
}: {
  medals: readonly Medal[]
  wide?: boolean
  padded?: boolean
}) {
  const colors = useColors()
  if (medals.length === 0) return null

  return (
    <View
      layout={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.xs,
        paddingHorizontal: padded ? (wide ? spacing.xl : spacing.lg) : 0,
        paddingBottom: spacing.sm,
      }}
    >
      {medals.map((medal) => (
        <View
          key={medal.kind}
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
          }}
          style={{ background: colors.brandSoft, cornerRadius: radii.pill }}
        >
          <Icon name={medalIcon(medal)} size={13} color={colors.brandDeep} />
          <Text variant="meta" color={colors.brandDeep}>
            {medalTitle(medal)}
          </Text>
        </View>
      ))}
    </View>
  )
}
