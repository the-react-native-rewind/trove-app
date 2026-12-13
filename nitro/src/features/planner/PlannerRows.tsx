// Ported from src/components/planner/{PlannerRows,FocusCircles,BreakBanner}.tsx
// on the planner-best-day branch, reworked to the one-list Planner:
// - No "Today's 3" or "Rest of the day" captions and no empty pick slots.
//   Morning and Evening keep their folding headers; the day has none.
// - The pick step reads "Pick today's focus" and shows how many are picked,
//   with no limit.
//
// Dropped: row animations (fold, circle fill) and accessibility props.

import { View } from 'nitro-ui-renderer'

import { circleLines, formatRemaining } from '@/lib/focus'
import { foldedLabel, type SectionCount } from '@/lib/planner'
import type { PlannerSection } from '@/lib/today'
import { colors, radii, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** The Morning or Evening header. Tapping it folds or opens the section. */
export function SectionHeaderRow({
  section,
  count,
  folded,
  needsPicks,
  onToggle,
  onAdd,
}: {
  section: PlannerSection
  count: SectionCount
  folded: boolean
  /** Morning only: the Pick step is still open. */
  needsPicks: boolean
  onToggle: () => void
  /** Opens the add row for a new routine in this section. */
  onAdd?: () => void
}) {
  const name = section === 'morning' ? 'Morning' : 'Evening'
  const label = folded && count.total > 0 ? foldedLabel(section, count) : name
  return (
    <View
      layout={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingLeft: spacing.sm, marginTop: spacing.sm }}
    >
      <Pressable onPress={onToggle} layout={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
        <View layout={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={section === 'morning' ? 'sunny-outline' : 'moon-outline'} size={18} color={colors.inkSoft} />
        </View>
        <Text variant="bodyMedium" color={colors.inkSoft}>
          {label}
        </Text>
        {folded && needsPicks ? (
          <Text variant="meta" color={colors.brand} layout={{ marginLeft: spacing.sm }}>
            · Pick today’s focus
          </Text>
        ) : null}
        <View layout={{ marginLeft: spacing.xs }}>
          <Icon name={folded ? 'chevron-forward' : 'chevron-down'} size={16} color={colors.inkFaint} />
        </View>
      </Pressable>
      {onAdd && !folded ? (
        <Pressable onPress={onAdd} layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="add" size={20} color={colors.inkFaint} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** The last step of the morning: choose the day's focus. Any number. */
export function PickStepRow({ picked, done, onPress }: { picked: number; done: boolean; onPress: () => void }) {
  return (
    <View>
      <Pressable
        onPress={onPress}
        layout={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingLeft: spacing.sm }}
      >
        <View layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={done ? 'star' : 'star-outline'} size={20} color={colors.brand} />
        </View>
        <View layout={{ flex: 1, gap: 2, paddingVertical: spacing.sm }}>
          <Text variant="body" color={done ? colors.inkSoft : colors.ink}>
            Pick today’s focus
          </Text>
          <Text variant="meta" color={colors.inkFaint}>
            {picked > 0
              ? `${picked} picked · tap to change`
              : done
                ? 'Nothing picked · tap to choose'
                : 'Mark what matters most today. As many as you like.'}
          </Text>
        </View>
        <View layout={{ width: 44, alignItems: 'center' }}>
          <Icon name="chevron-forward" size={16} color={colors.inkFaint} />
        </View>
      </Pressable>
      <Divider />
    </View>
  )
}

/** A quiet note when the day holds more than usually gets done. Never blocks. */
export function GuardrailRow({ text }: { text: string }) {
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
      <Icon name="information-circle-outline" size={16} color={colors.inkFaint} />
      <Text variant="meta" color={colors.inkSoft} layout={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  )
}

function Circle({ filled, ring }: { filled: boolean; ring?: boolean }) {
  return (
    <View
      layout={{ width: 14, height: 14, borderWidth: 1.5 }}
      style={{
        borderColor: ring ? colors.brand : filled ? colors.brand : colors.inkFaint,
        background: filled ? colors.brand : ring ? colors.brandSoft : 'transparent',
        cornerRadius: 7,
      }}
    />
  )
}

/**
 * The circles under a line: one filled circle per finished session today, a
 * ringed one while a session runs, and the start or stop control.
 */
export function FocusRow({
  filled,
  running,
  remainingMs,
  lifetime,
  canStart,
  onStart,
  onStop,
}: {
  filled: number
  running: boolean
  remainingMs: number
  lifetime: string | null
  canStart: boolean
  onStart: () => void
  onStop: () => void
}) {
  const rows = circleLines(filled + (running ? 1 : 0))
  // A pick with no sessions yet still shows one empty circle, as a place to start.
  const showEmpty = rows.length === 0
  let drawn = 0
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xs }}>
      <View layout={{ gap: 4 }}>
        {showEmpty ? (
          <View layout={{ flexDirection: 'row', gap: 5 }}>
            <Circle filled={false} />
          </View>
        ) : (
          rows.map((count, index) => (
            <View key={index} layout={{ flexDirection: 'row', gap: 5 }}>
              {Array.from({ length: count }).map((_, i) => {
                drawn += 1
                const isRing = running && drawn === filled + 1
                return <Circle key={i} filled={!isRing} ring={isRing} />
              })}
            </View>
          ))
        )}
      </View>
      {running ? (
        <Pressable
          onPress={onStop}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: spacing.sm }}
          style={{ background: colors.brandSoft, cornerRadius: radii.pill }}
        >
          <Icon name="stop" size={12} color={colors.brand} />
          <Text variant="meta" color={colors.brand}>
            {formatRemaining(remainingMs)}
          </Text>
        </Pressable>
      ) : canStart ? (
        <Pressable
          onPress={onStart}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: spacing.sm }}
          style={{ background: colors.surfaceAlt, cornerRadius: radii.pill }}
        >
          <Icon name="play" size={12} color={colors.inkSoft} />
          <Text variant="meta" color={colors.inkSoft}>
            Focus
          </Text>
        </Pressable>
      ) : null}
      {lifetime ? (
        <Text variant="meta" color={colors.inkFaint}>
          {lifetime}
        </Text>
      ) : null}
    </View>
  )
}

/** After a session: take a break, with one quick thing to do in it. */
export function BreakBanner({
  text,
  canAct,
  onAct,
  onNext,
  onDismiss,
}: {
  text: string
  canAct: boolean
  onAct: () => void
  onNext: () => void
  onDismiss: () => void
}) {
  return (
    <View
      layout={{ marginHorizontal: spacing.lg, marginTop: spacing.sm, padding: spacing.md, gap: spacing.sm }}
      style={{ background: colors.brandSoft, cornerRadius: radii.card }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Text variant="body" layout={{ flex: 1 }}>
          {text}
        </Text>
        <Pressable onPress={onDismiss} layout={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={16} color={colors.inkSoft} />
        </Pressable>
      </View>
      {canAct ? (
        <View layout={{ flexDirection: 'row', gap: spacing.lg }}>
          <Text variant="meta" color={colors.brand} onPress={onAct}>
            Tick it off
          </Text>
          <Text variant="meta" color={colors.inkSoft} onPress={onNext}>
            Next
          </Text>
        </View>
      ) : null}
    </View>
  )
}
