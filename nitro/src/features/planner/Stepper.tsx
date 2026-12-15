// Ported from src/components/planner/EveningStartStepper.tsx, made general so
// the focus session length uses the same control.
//
// Changed: the time is written as "6:00 pm" by hand rather than with
// toLocaleTimeString, which the NitroUI runtime may not localise.

import { View } from 'nitro-ui-renderer'

import { hapticSelection } from '@/lib/haptics'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

/** Minus, a value, plus. Each press moves one step. */
export function Stepper({
  label,
  canLess,
  canMore,
  onLess,
  onMore,
}: {
  label: string
  canLess: boolean
  canMore: boolean
  onLess: () => void
  onMore: () => void
}) {
  const colors = useColors()
  function button(icon: 'remove' | 'add', enabled: boolean, onPress: () => void) {
    return (
      <Pressable
        onPress={() => {
          if (!enabled) return
          hapticSelection()
          onPress()
        }}
        disabled={!enabled}
        layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        style={{ background: colors.surface, cornerRadius: radii.pill, opacity: enabled ? 1 : 0.4 }}
      >
        <Icon name={icon} size={18} color={colors.ink} />
      </Pressable>
    )
  }
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      {button('remove', canLess, onLess)}
      <Text variant="bodyMedium" layout={{ minWidth: 72 }} align="center">
        {label}
      </Text>
      {button('add', canMore, onMore)}
    </View>
  )
}

const EARLIEST = 15 * 60
const LATEST = 23 * 60
const STEP = 30

/** '18:30' or '18:30:00' → minutes after midnight, kept to 15:00–23:00; 18:00 when unreadable. */
export function eveningMinutes(value: string | null | undefined): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(value ?? '')
  const minutes = match ? Number(match[1]) * 60 + Number(match[2]) : 18 * 60
  return Math.min(LATEST, Math.max(EARLIEST, minutes))
}

export function eveningValue(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0')
  const m = String(minutes % 60).padStart(2, '0')
  return `${h}:${m}`
}

/** "6:00 pm". */
export function eveningLabel(value: string | null | undefined): string {
  const minutes = eveningMinutes(value)
  const hour = Math.floor(minutes / 60)
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`
}

/** Earlier / later in half hours, from 3:00 pm to 11:00 pm. */
export function EveningStartStepper({
  value,
  onChange,
}: {
  value: string | null | undefined
  onChange: (next: string) => void
}) {
  const minutes = eveningMinutes(value)
  return (
    <Stepper
      label={eveningLabel(value)}
      canLess={minutes > EARLIEST}
      canMore={minutes < LATEST}
      onLess={() => onChange(eveningValue(minutes - STEP))}
      onMore={() => onChange(eveningValue(minutes + STEP))}
    />
  )
}
