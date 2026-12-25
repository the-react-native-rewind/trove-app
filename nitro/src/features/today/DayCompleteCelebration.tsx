import { useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import {
  dayCompleteCopy,
  medalTitle,
  type DayMedalTier,
  type Medal,
} from '@/lib/medals'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'

function MedalCenterpiece({ medals }: { medals: readonly Medal[] }) {
  const colors = useColors()
  const view = useRef<ViewRef | null>(null)

  useEffect(() => {
    const node = view.current
    if (node === null) return
    node.setScale(0.72, 0.72, 1)
    node.opacity = 0
    node.animateSpring(0.55, 0.74, () => {
      node.setScale(1, 1, 1)
      node.opacity = 1
    }).startAnimation()
  }, [])

  const day = medals.find((medal) => medal.kind === 'day')
  const tier: DayMedalTier = day && day.kind === 'day' ? day.tier : 'bronze'
  const fill = tier === 'gold' ? colors.honey : tier === 'silver' ? colors.brandSoft : colors.surfaceAlt
  const ink = tier === 'gold' ? colors.ink : colors.brandDeep

  return (
    <View layout={{ alignItems: 'center', gap: spacing.md }}>
      <View
        ref={view}
        layout={{
          width: 132,
          height: 132,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 3,
        }}
        style={{
          background: fill,
          cornerRadius: 66,
          borderColor: colors.honey,
        }}
      >
        <Icon name="medal" size={54} color={ink} />
      </View>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs }}>
        {medals.map((medal) => (
          <View
            key={medal.kind}
            layout={{ paddingHorizontal: spacing.sm, paddingVertical: 4 }}
            style={{ background: colors.surface, cornerRadius: radii.pill }}
          >
            <Text variant="meta" color={colors.inkSoft}>
              {medalTitle(medal)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const colors = useColors()
  return (
    <View layout={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text font="Fraunces_600SemiBold" size={22} color={colors.ink}>
        {value}
      </Text>
      <Text variant="meta" color={colors.inkFaint} center>
        {label}
      </Text>
    </View>
  )
}

export function DayCompleteCelebration({
  medals,
  actionsCompleted,
  routinesChecked,
  focusMinutes,
  onDone,
}: {
  medals: readonly Medal[]
  actionsCompleted: number
  routinesChecked: number
  focusMinutes: number
  onDone: () => void
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const day = medals.find((medal) => medal.kind === 'day')
  const copy = dayCompleteCopy(day && day.kind === 'day' ? day.tier : 'bronze')

  return (
    <View
      layout={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        paddingTop: insets.top + spacing.xl,
        paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.lg,
        paddingHorizontal: spacing.lg,
        justifyContent: 'space-between',
      }}
      style={{ background: colors.paper }}
    >
      <View layout={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl }}>
        <Text variant="meta" color={colors.inkFaint} uppercase>
          Today
        </Text>
        <Text font="Fraunces_600SemiBold" size={32} lineHeight={38} color={colors.ink} center>
          {copy.title}
        </Text>
        <Text variant="body" color={colors.inkSoft} center>
          {copy.body}
        </Text>
      </View>

      <MedalCenterpiece medals={medals} />

      <View layout={{ gap: spacing.xl }}>
        <View
          layout={{
            flexDirection: 'row',
            paddingVertical: spacing.lg,
            paddingHorizontal: spacing.md,
          }}
          style={{ background: colors.surface, cornerRadius: radii.lg }}
        >
          <Stat label="Actions" value={`${actionsCompleted}`} />
          <Stat label="Routines" value={`${routinesChecked}`} />
          {focusMinutes > 0 ? <Stat label="Focus" value={`${focusMinutes}m`} /> : null}
        </View>
        <Button label="Done for today" onPress={onDone} />
      </View>
    </View>
  )
}
