import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { toDateString } from '@/lib/format'
import { hapticSelection } from '@/lib/haptics'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Icon } from './Icon'
import { Pressable } from './Pressable'
import { Text } from './Text'

export type DateSpinnerProps = {
  visible: boolean
  value: string | null // YYYY-MM-DD
  /** Earliest day that can be picked, as YYYY-MM-DD. */
  minimumDate?: string
  onChange: (date: string | null) => void
  onClose: () => void
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function parse(value: string): Date {
  return new Date(`${value}T00:00:00`)
}

/**
 * An inline month calendar for picking a day.
 *
 * NitroUI 0.2.1 has no native date picker, so the month grid is drawn here.
 * Weeks start on Monday.
 */
export function DateSpinner({ visible, value, minimumDate, onChange, onClose }: DateSpinnerProps) {
  const colors = useColors()
  const selected = value ? parse(value) : null
  const [month, setMonth] = useState(() => {
    const anchor = selected ?? new Date()
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  })
  if (!visible) return null

  const today = toDateString(new Date())
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  // getDay() is 0 for Sunday; shift so Monday is column 0.
  const lead = (month.getDay() + 6) % 7
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7))

  const step = (delta: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))

  return (
    <View
      layout={{ padding: spacing.md, gap: spacing.sm, borderWidth: 1 }}
      style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => step(-1)} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-back" size={20} color={colors.brandDeep} />
        </Pressable>
        <Text variant="bodyMedium">
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </Text>
        <Pressable onPress={() => step(1)} layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-forward" size={20} color={colors.brandDeep} />
        </Pressable>
      </View>

      <View layout={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((day, index) => (
          <View key={index} layout={{ flex: 1, alignItems: 'center' }}>
            <Text variant="label" color={colors.inkFaint}>
              {day}
            </Text>
          </View>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} layout={{ flexDirection: 'row' }}>
          {week.map((day, dayIndex) => {
            if (day === null) return <View key={dayIndex} layout={{ flex: 1, height: 38 }} />
            const date = toDateString(new Date(month.getFullYear(), month.getMonth(), day))
            const isSelected = date === value
            const disabled = minimumDate !== undefined && date < minimumDate
            return (
              <View key={dayIndex} layout={{ flex: 1, alignItems: 'center' }}>
                <Pressable
                  disabled={disabled}
                  onPress={() => {
                    hapticSelection()
                    onChange(date)
                    onClose()
                  }}
                  layout={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1 }}
                  style={{
                    background: isSelected ? colors.brand : undefined,
                    borderColor: date === today && !isSelected ? colors.brand : 'transparent',
                    cornerRadius: 19,
                    opacity: disabled ? 0.3 : 1,
                  }}
                >
                  <Text variant="bodyMedium" color={isSelected ? colors.onBrand : colors.ink}>
                    {day}
                  </Text>
                </Pressable>
              </View>
            )
          })}
        </View>
      ))}
    </View>
  )
}
