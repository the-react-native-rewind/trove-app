// Changed from the Expo version:
// - The text fields no longer grow with what is typed. A NitroUI input needs a
//   fixed height, so each row sets one from a rough count of the lines its
//   text will wrap to. Text that wraps further scrolls inside the field.
// - Inputs draw in the system font at 17 points; NitroUI inputs take no font,
//   size or colour.
// - Hit slop is gone. The remove button is drawn larger instead and pulled
//   back with negative margins, so the cross sits where it did.
// - Accessibility props are dropped. NitroUI 0.2.1 has none.

import { View } from 'nitro-ui-renderer'

import { hapticLight } from '@/lib/haptics'
import {
  WEEKDAY_ORDER,
  type OnboardingAction,
  type OnboardingRoutine,
  type Weekday,
} from '@/lib/onboarding'
import { WEEKDAY_PICKER_ORDER, WEEKDAY_SHORT } from '@/lib/today'
import { colors, radii, spacing } from '@/theme/tokens'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

// One line of a NitroUI input: the system font at 17 points.
const FIELD_LINE = 21
const FIELD_PAD = 6
const FIELD_MAX_LINES = 4

/** A height for a multi-line field, from roughly how many lines its text takes. */
function fieldLayout(text: string, charsPerLine: number) {
  const lines = Math.min(FIELD_MAX_LINES, Math.max(1, Math.ceil(text.length / charsPerLine)))
  return { flex: 1, height: lines * FIELD_LINE + FIELD_PAD * 2, paddingVertical: FIELD_PAD }
}

const REMOVE_SLOP = 8

function RemoveButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      layout={{
        width: 18 + REMOVE_SLOP * 2,
        height: 18 + REMOVE_SLOP * 2,
        marginHorizontal: -REMOVE_SLOP,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="close" size={18} color={colors.inkFaint} />
    </Pressable>
  )
}

const row = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  paddingVertical: spacing.xs,
} as const

/** One editable action: title, a toggle for the planned day, and a remove button. */
export function ActionRow({
  action,
  dayLabel = 'Today',
  onChangeTitle,
  onToggleToday,
  onRemove,
}: {
  action: OnboardingAction
  /** The day being planned: Today, or Tomorrow in the evening. */
  dayLabel?: string
  onChangeTitle: (title: string) => void
  /** Leave out to hide the day toggle, where the day is not being chosen. */
  onToggleToday?: () => void
  onRemove: () => void
}) {
  return (
    <View layout={row}>
      <View
        layout={{ width: 8, height: 8, borderWidth: 1.5 }}
        style={{ cornerRadius: 4, borderColor: colors.inkFaint }}
      />
      <Input
        value={action.title}
        onChangeText={onChangeTitle}
        placeholder="Action"
        multiline
        // The day toggle takes room from the title.
        layout={fieldLayout(action.title, onToggleToday ? 18 : 26)}
      />
      {onToggleToday ? (
        <Pressable
          onPress={onToggleToday}
          layout={{ paddingHorizontal: spacing.sm + 2, paddingVertical: 3, borderWidth: 1 }}
          style={{
            cornerRadius: radii.pill,
            borderColor: action.today ? colors.brand : colors.hairline,
            background: action.today ? colors.brand : undefined,
          }}
        >
          <Text variant="meta" color={action.today ? colors.onBrand : colors.inkSoft}>
            {dayLabel}
          </Text>
        </Pressable>
      ) : null}
      <RemoveButton onPress={onRemove} />
    </View>
  )
}

/** One editable routine: text, the days it falls on, and a remove button. */
export function RoutineRow({
  routine,
  onChangeText,
  onChangeDays,
  onRemove,
}: {
  routine: OnboardingRoutine
  onChangeText: (text: string) => void
  onChangeDays: (days: Weekday[]) => void
  onRemove: () => void
}) {
  // No days listed means every day.
  const on = routine.days.length === 0 ? WEEKDAY_ORDER : routine.days

  function toggle(day: Weekday) {
    const next = on.includes(day) ? on.filter((d) => d !== day) : [...on, day]
    if (next.length === 0) return // a routine has to fall on at least one day
    hapticLight()
    onChangeDays(WEEKDAY_ORDER.filter((d) => next.includes(d)))
  }

  return (
    <View layout={{ paddingVertical: spacing.xs, gap: spacing.xs }}>
      <View layout={row}>
        <Icon name="repeat" size={16} color={colors.inkFaint} />
        <Input
          value={routine.text}
          onChangeText={onChangeText}
          placeholder="Routine"
          multiline
          layout={fieldLayout(routine.text, 28)}
        />
        <RemoveButton onPress={onRemove} />
      </View>
      <View layout={{ flexDirection: 'row', gap: spacing.sm, paddingLeft: 16 + spacing.sm }}>
        {WEEKDAY_PICKER_ORDER.map((index) => {
          const day = WEEKDAY_ORDER[index]
          const selected = on.includes(day)
          return (
            <Pressable
              key={day}
              onPress={() => toggle(day)}
              layout={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1 }}
              style={{
                cornerRadius: 17,
                borderColor: selected ? colors.brandSoft : colors.hairline,
                background: selected ? colors.brandSoft : undefined,
              }}
            >
              <Text variant="meta" color={selected ? colors.brandDeep : colors.inkFaint}>
                {WEEKDAY_SHORT[index].charAt(0)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
