// Ported from src/components/ScheduleDaySheet.tsx.
//
// Dropped: the accessibility props, and `hitSlop` on the close button (it
// gets a fixed hit area instead). The date row opens the kit's inline
// calendar where the original opened the native date spinner; the calendar
// closes itself when a day is tapped.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useSubsteps } from '@/data/substeps'
import { useIsWide } from '@/hooks/useIsWide'
import { formatDayLabel } from '@/lib/format'
import { hapticLight } from '@/lib/haptics'
import { localToday, shiftDay } from '@/lib/today'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { DateSpinner } from '@/ui/DateSpinner'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** Today, Tomorrow, or the date, for a day an action is planned on. */
export function planDayLabel(day: string, asOf = localToday()): string {
  if (day === asOf) return 'Today'
  if (day === shiftDay(asOf, 1)) return 'Tomorrow'
  return formatDayLabel(day)
}

/**
 * Pick which day's plan an action goes on. Opened by holding the Today chip.
 * `currentDay` is the day it is planned on now, if any.
 *
 * With `stuckTaskId` it is opened from a stuck action that already has open
 * steps: the steps say what to do, so the sheet explains why a day helps and
 * shows the next step.
 */
export function ScheduleDaySheet({
  title,
  currentDay,
  onPick,
  onRemove,
  onClose,
  stuckTaskId = null,
}: {
  /** The action's title. Null closes the sheet. */
  title: string | null
  /** Set when opened from a stuck action's "Put it on a day". */
  stuckTaskId?: string | null
  currentDay: string | null
  onPick: (day: string) => void
  onRemove: () => void
  onClose: () => void
}) {
  const colors = useColors()
  const isWide = useIsWide()
  const today = localToday()
  const tomorrow = shiftDay(today, 1)
  const [heldTitle, setHeldTitle] = useState(title)
  const [showPicker, setShowPicker] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [heldStuckId, setHeldStuckId] = useState(stuckTaskId)
  // Keep the last title on screen while the sheet slides away, and start each
  // opening with the calendar closed.
  if (title !== null && title !== heldTitle) {
    setHeldTitle(title)
    setShowPicker(false)
    setPicked(null)
  }
  if (title !== null && stuckTaskId !== heldStuckId) setHeldStuckId(stuckTaskId)

  return (
    <FadeSheet visible={title !== null} wide={isWide} scroll onClose={onClose}>
      {/* Same surface as the planner's sheets. */}
      <SheetBottom
        layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          <Text variant="sectionHeading" layout={{ flex: 1 }}>
            {heldStuckId ? 'Give it a day' : 'Put on a day'}
          </Text>
          <Pressable onPress={onClose} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={24} color={colors.inkSoft} />
          </Pressable>
        </View>
        {heldTitle ? (
          <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
            {heldTitle}
          </Text>
        ) : null}
        {heldStuckId ? <WhyADay taskId={heldStuckId} /> : null}

        <DayRow label="Today" selected={currentDay === today} onPress={() => onPick(today)} />
        <DayRow label="Tomorrow" selected={currentDay === tomorrow} onPress={() => onPick(tomorrow)} />
        <DayRow
          label={picked ? formatDayLabel(picked) : 'Pick a date'}
          icon="calendar-outline"
          selected={false}
          onPress={() => setShowPicker((shown) => !shown)}
        />
        <DateSpinner
          visible={showPicker}
          value={picked ?? currentDay ?? tomorrow}
          minimumDate={today}
          onChange={(date) => {
            if (date && date >= today) setPicked(date)
          }}
          onClose={() => setShowPicker(false)}
        />
        {picked ? (
          <Button label={`Put on ${planDayLabel(picked, today)}`} size="md" onPress={() => onPick(picked)} />
        ) : null}
        {currentDay ? (
          <Pressable
            onPress={() => {
              hapticLight()
              onRemove()
            }}
            layout={rowLayout}
            style={{ background: colors.surfaceAlt, cornerRadius: radii.button }}
          >
            <Text variant="bodyMedium" color={colors.priorityHigh} layout={{ flex: 1 }}>
              Take off {planDayLabel(currentDay, today).toLowerCase()}
            </Text>
          </Pressable>
        ) : null}
      </SheetBottom>
    </FadeSheet>
  )
}

/** Why a stuck action with steps needs a day, and the step to start with. */
function WhyADay({ taskId }: { taskId: string }) {
  const colors = useColors()
  const steps = useSubsteps(taskId)
  const next = steps.data?.find((step) => !step.done)
  return (
    <View layout={{ gap: spacing.sm }}>
      <View
        layout={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md }}
        style={{ background: colors.brandSoft, cornerRadius: radii.button }}
      >
        <Icon name="bulb-outline" size={18} color={colors.brandDeep} />
        <Text variant="body" color={colors.brandDeep} layout={{ flex: 1 }}>
          This action already has its steps. What it is missing is a when: research on follow-through finds that
          deciding the day you will do something makes you much more likely to do it.
        </Text>
      </View>
      {next ? (
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="footsteps-outline" size={16} color={colors.inkSoft} />
          <Text variant="meta" color={colors.inkSoft} numberOfLines={2} layout={{ flex: 1 }}>
            Start with: {next.title}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

const rowLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingVertical: spacing.md,
  paddingHorizontal: spacing.md,
} as const

function DayRow({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string
  icon?: IconName
  selected: boolean
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={() => {
        hapticLight()
        onPress()
      }}
      layout={rowLayout}
      style={{ background: selected ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.button }}
    >
      {icon ? <Icon name={icon} size={18} color={colors.inkSoft} /> : null}
      <Text variant="bodyMedium" layout={{ flex: 1 }}>
        {label}
      </Text>
      {selected ? <Icon name="checkmark" size={18} color={colors.brandDeep} /> : null}
    </Pressable>
  )
}
