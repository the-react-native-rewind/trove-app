// The small pieces Today's rows and sheets share. Split out of
// src/components/TodayView.tsx; see ../TodayView.tsx for what the port changed.

import { View } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { hapticLight, hapticSelection } from '@/lib/haptics'
import { WEEKDAY_PICKER_ORDER, WEEKDAY_SHORT } from '@/lib/today'
import { radii, resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** The hairline-divided row every line, suggestion and inbox item sits in. */
export const rowLayout = {
  minHeight: 52,
  flexDirection: 'row',
  alignItems: 'center',
  paddingLeft: spacing.sm,
} satisfies ComponentProps<typeof View>['layout']

/** A 44pt square: the checkbox, the reorder handle, and the gaps that stand in for them. */
export const slotLayout = {
  width: 44,
  height: 44,
  alignItems: 'center',
  justifyContent: 'center',
} satisfies ComponentProps<typeof View>['layout']

/** The circle a line or action belongs to: its dot and its name. */
export function CircleBadge({ name, color }: { name: string; color: string | null }) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
      <AccentDot color={resolveAccent(color)} size={8} />
      <Text variant="meta" color={colors.inkFaint} numberOfLines={1} layout={{ flexShrink: 1 }}>
        {name}
      </Text>
    </View>
  )
}

export function SheetAction({
  label,
  detail,
  destructive,
  quiet,
  onPress,
}: {
  label: string
  detail?: string
  destructive?: boolean
  quiet?: boolean
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={() => {
        if (!quiet) hapticLight()
        onPress()
      }}
      layout={{ paddingVertical: spacing.md, paddingHorizontal: spacing.md, gap: 2 }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.button }}
    >
      <Text variant="bodyMedium" color={destructive ? colors.priorityHigh : colors.ink}>
        {label}
      </Text>
      {detail ? (
        <Text variant="meta" color={colors.inkFaint}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  )
}

/** The text box in the edit and picker sheets. */
export function SheetInput({
  value,
  onChangeText,
  placeholder,
  autoFocus,
  onSubmitEditing,
}: {
  value: string
  onChangeText: (text: string) => void
  placeholder: string
  autoFocus?: boolean
  /** The return key was pressed. Without it the key just puts the keyboard away. */
  onSubmitEditing?: () => void
}) {
  const colors = useColors()
  return (
    <Input
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      returnKeyType={onSubmitEditing ? 'done' : 'search'}
      onSubmitEditing={onSubmitEditing}
      layout={{ height: 44, paddingHorizontal: spacing.md }}
      style={{ background: colors.paper, cornerRadius: radii.button }}
    />
  )
}

export type RepeatChoice = 'every' | 'weekdays' | 'custom'

/** Every day, weekdays, or hand-picked days. Shared by Repeat and New routine. */
export function RepeatPicker({
  choice,
  onChoice,
  customDays,
  onCustomDays,
}: {
  choice: RepeatChoice
  onChoice: (next: RepeatChoice) => void
  customDays: number[]
  onCustomDays: (update: (current: number[]) => number[]) => void
}) {
  const colors = useColors()
  return (
    <>
      <ChoiceRow label="Every day" selected={choice === 'every'} onPress={() => onChoice('every')} />
      <ChoiceRow label="Weekdays" selected={choice === 'weekdays'} onPress={() => onChoice('weekdays')} />
      <ChoiceRow label="Specific days" selected={choice === 'custom'} onPress={() => onChoice('custom')} />
      {choice === 'custom' ? (
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {WEEKDAY_PICKER_ORDER.map((index) => {
            const selected = customDays.includes(index)
            return (
              <Pressable
                key={index}
                onPress={() => {
                  hapticSelection()
                  onCustomDays((current) =>
                    current.includes(index) ? current.filter((day) => day !== index) : [...current, index],
                  )
                }}
                layout={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
                style={{ background: selected ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.pill }}
              >
                <Text variant="meta" color={selected ? colors.brandDeep : colors.inkSoft}>
                  {WEEKDAY_SHORT[index]}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </>
  )
}

/** The filled row a sheet offers as one of several choices. */
export const choiceLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingVertical: spacing.md,
  paddingHorizontal: spacing.md,
} satisfies ComponentProps<typeof View>['layout']

function ChoiceRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={() => {
        hapticSelection()
        onPress()
      }}
      layout={choiceLayout}
      style={{ background: selected ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.button }}
    >
      <Text variant="bodyMedium" layout={{ flex: 1 }}>
        {label}
      </Text>
      {selected ? <Icon name="checkmark" size={18} color={colors.brandDeep} /> : null}
    </Pressable>
  )
}
