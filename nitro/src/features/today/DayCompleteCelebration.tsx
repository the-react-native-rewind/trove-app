import { useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import { BloobyMark, medalLook } from '@/features/BloobyMark'
import { badgeCopy, type BadgeCelebration } from '@/lib/medalTrigger'
import { medalTitle, type Medal } from '@/lib/medals'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Text } from '@/ui/Text'

function MedalCenterpiece({ medals, featured }: { medals: readonly Medal[]; featured: Medal }) {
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

  return (
    <View layout={{ alignItems: 'center', gap: spacing.md }}>
      <View ref={view} layout={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}>
        <BloobyMark
          look={medalLook(featured)}
          size={220}
          cheer
          badge
          fallbackMedal={featured}
        />
      </View>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs }}>
        {medals.map((medal) => (
          <MedalChip key={medal.kind} medal={medal} />
        ))}
      </View>
    </View>
  )
}

function MedalChip({ medal }: { medal: Medal }) {
  const colors = useColors()
  return (
    <View
      layout={{ paddingHorizontal: spacing.sm, paddingVertical: 4 }}
      style={{ background: colors.surface, cornerRadius: radii.pill }}
    >
      <Text variant="meta" color={colors.inkSoft}>
        {medalTitle(medal)}
      </Text>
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
  celebration,
  actionsCompleted,
  routinesChecked,
  focusMinutes,
  onDone,
}: {
  celebration: BadgeCelebration
  actionsCompleted: number
  routinesChecked: number
  focusMinutes: number
  onDone: () => void
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const copy = badgeCopy(celebration.featured)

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
          {copy.eyebrow}
        </Text>
        <Text font="Fraunces_600SemiBold" size={32} lineHeight={38} color={colors.ink} center>
          {copy.title}
        </Text>
        <Text variant="body" color={colors.inkSoft} center>
          {copy.body}
        </Text>
      </View>

      <MedalCenterpiece medals={celebration.medals} featured={celebration.featured} />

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
        <Button label={copy.doneLabel} onPress={onDone} />
      </View>
    </View>
  )
}
