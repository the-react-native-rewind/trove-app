// Ported from src/components/planner/{PlannerRows,FocusCircles,BreakBanner}.tsx
// on the planner-best-day branch, reworked to the one-list Planner:
// - Morning and Evening keep their folding headers; the day has none.
// - Meetings sit in the day as quiet time anchors, with no checkbox.
//
// Dropped: row animations (fold, circle fill) and accessibility props.

import { View } from 'nitro-ui-renderer'

import { circleLines, formatRemaining } from '@/lib/focus'
import { foldedLabel, type SectionCount } from '@/lib/planner'
import type { PlannerSection } from '@/lib/today'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** The Morning or Evening header. Tapping it folds or opens the section. */
export function SectionHeaderRow({
  section,
  count,
  folded,
  onToggle,
  onAdd,
}: {
  section: PlannerSection
  count: SectionCount
  folded: boolean
  onToggle: () => void
  /** Opens the add row for a new routine in this section. */
  onAdd?: () => void
}) {
  const colors = useColors()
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
        <View layout={{ marginLeft: spacing.xs }}>
          <Icon name={folded ? 'chevron-forward' : 'chevron-down'} size={16} color={colors.inkFaint} />
        </View>
      </Pressable>
      {onAdd ? (
        <Pressable onPress={onAdd} layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="add" size={20} color={colors.inkFaint} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** A meeting from the device calendar. Not a task: no checkbox, no drag handle. */
export function MeetingAnchorRow({ label, passed }: { label: string; passed: boolean }) {
  const colors = useColors()
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 36,
        paddingLeft: 52,
        paddingRight: spacing.lg,
        paddingVertical: spacing.xs,
        gap: spacing.sm,
      }}
    >
      <View
        layout={{ width: 18, height: 1 }}
        style={{ background: passed ? colors.hairlineSoft : colors.hairline }}
      />
      <Text variant="meta" color={passed ? colors.inkFaint : colors.inkSoft} numberOfLines={1} layout={{ flex: 1 }}>
        {label}
      </Text>
    </View>
  )
}

/** A quiet prompt to connect a calendar in Settings. Dismiss hides it on this device. */
export function CalendarPromptRow({
  onConnect,
  onDismiss,
}: {
  onConnect: () => void
  onDismiss: () => void
}) {
  const colors = useColors()
  return (
    <View
      layout={{
        marginHorizontal: spacing.lg,
        marginTop: spacing.sm,
        padding: spacing.md,
        gap: spacing.sm,
      }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.card }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Text variant="body" layout={{ flex: 1 }}>
          Show meetings from your Google Calendar beside the day’s actions.
        </Text>
        <Pressable onPress={onDismiss} layout={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={16} color={colors.inkSoft} />
        </Pressable>
      </View>
      <Text variant="meta" color={colors.brand} onPress={onConnect}>
        Connect a calendar
      </Text>
    </View>
  )
}

/** The empty day's way in: sits between Morning and Evening until an action is on the day. */
export function EmptyDayAddRow({ onPress }: { onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={{
        marginHorizontal: spacing.lg,
        marginVertical: spacing.lg,
        minHeight: 88,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        padding: spacing.md,
      }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.card }}
    >
      <Icon name="add" size={22} color={colors.brand} />
      <Text variant="bodyMedium">Add an action</Text>
      <Text variant="meta" color={colors.inkFaint} center>
        Pick from My Actions, in the same order.
      </Text>
    </Pressable>
  )
}

function Circle({ filled, ring }: { filled: boolean; ring?: boolean }) {
  const colors = useColors()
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
  const colors = useColors()
  const rows = circleLines(filled + (running ? 1 : 0))
  // An action with no sessions yet still shows one empty circle, as a place to start.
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
  const colors = useColors()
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
