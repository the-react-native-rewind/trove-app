// Ported from src/components/form.tsx.
//
// Dropped: the web-only custom colour swatch (`<input type="color">`), the
// accessibility props, and `hitSlop` on the "Clear" date link (it gets padding
// instead). The due date picker shows the kit's inline calendar where the
// original opened the native date spinner.

import { View } from 'nitro-ui-renderer'
import { useState, type ComponentProps, type ReactNode } from 'react'

import { useRoster } from '@/data/members'
import { formatDueDate } from '@/lib/format'
import { assigneeTap } from '@/lib/handoff'
import { hapticLight } from '@/lib/haptics'
import {
  defaultWeekday,
  nextRecurrenceDate,
  repeatChoice,
  repeatRuleFromTask,
  repeatScheduleCopy,
  WEEKDAY_CHOICES,
  type RepeatChoice,
  type RepeatRule,
  type RepeatUnit,
} from '@/lib/recurrence'
import type { SpaceWithMeta } from '@/lib/types'
import { canWrite } from '@/lib/types'
import { radii, resolveAccent, spaceAccentOrder, spaceAccents, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { DateSpinner } from '@/ui/DateSpinner'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

type ViewLayout = NonNullable<ComponentProps<typeof View>['layout']>

const field: ViewLayout = { gap: spacing.sm }
const chipRow: ViewLayout = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }

export function FieldLabel({ children }: { children: string }) {
  const colors = useColors()
  return (
    <Text variant="label" color={colors.inkSoft} layout={{ marginLeft: 2 }}>
      {children}
    </Text>
  )
}

/** One pill in a row of choices: filled when selected, outlined when not. */
function Chip({
  selected,
  onPress,
  children,
}: {
  selected: boolean
  onPress: () => void
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs + 2,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderWidth: 1,
      }}
      style={{
        background: selected ? colors.brand : colors.surface,
        borderColor: selected ? colors.brand : colors.hairline,
        cornerRadius: radii.pill,
      }}
    >
      {children}
    </Pressable>
  )
}

function ChipLabel({ selected, children }: { selected: boolean; children: string }) {
  const colors = useColors()
  return (
    <Text variant="bodyMedium" color={selected ? colors.onBrand : colors.inkSoft}>
      {children}
    </Text>
  )
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (color: string) => void
}) {
  const colors = useColors()
  const resolved = resolveAccent(value)

  return (
    <View layout={field}>
      <FieldLabel>Accent colour</FieldLabel>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {spaceAccentOrder.map((name) => {
          const hex = spaceAccents[name]
          const selected = resolved.toLowerCase() === hex.toLowerCase()
          return (
            <Pressable
              key={name}
              onPress={() => {
                if (!selected) hapticLight()
                onChange(name)
              }}
              layout={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 2 }}
              style={{ background: hex, borderColor: selected ? colors.ink : 'transparent', cornerRadius: 19 }}
            >
              {selected ? <Icon name="checkmark" size={18} color={colors.white} /> : null}
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

type Option<T extends string> = { value: T; label: string; color?: string }

export function OptionChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Option<T>[]
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <View layout={field}>
      <FieldLabel>{label}</FieldLabel>
      <View layout={chipRow}>
        {options.map((opt) => {
          const selected = opt.value === value
          return (
            <Chip
              key={opt.value}
              selected={selected}
              onPress={() => {
                if (!selected) hapticLight()
                onChange(opt.value)
              }}
            >
              {opt.color ? <AccentDot color={opt.color} size={9} /> : null}
              <ChipLabel selected={selected}>{opt.label}</ChipLabel>
            </Chip>
          )
        })}
      </View>
    </View>
  )
}

/** Pick a circle. Unlike SpacePicker, this includes circles the person can only view. */
export function CirclePicker({
  circles,
  value,
  onChange,
  label = 'Circle',
}: {
  circles: { id: string; name: string; color: string }[]
  value: string | null
  onChange: (circleId: string) => void
  label?: string
}) {
  return (
    <View layout={field}>
      <FieldLabel>{label}</FieldLabel>
      <View layout={chipRow}>
        {circles.map((circle) => {
          const selected = circle.id === value
          return (
            <Chip
              key={circle.id}
              selected={selected}
              onPress={() => {
                if (!selected) hapticLight()
                onChange(circle.id)
              }}
            >
              <AccentDot color={circle.color} size={9} />
              <ChipLabel selected={selected}>{circle.name}</ChipLabel>
            </Chip>
          )
        })}
      </View>
    </View>
  )
}

export function SpacePicker({
  spaces,
  value,
  onChange,
  showLabel = true,
}: {
  spaces: SpaceWithMeta[]
  value: string | null
  onChange: (spaceId: string) => void
  /** Set false where a heading above already names the field. */
  showLabel?: boolean
}) {
  const writableSpaces = spaces.filter((s) => canWrite(s.role))
  return (
    <View layout={field}>
      {showLabel ? <FieldLabel>Circle</FieldLabel> : null}
      <View layout={chipRow}>
        {writableSpaces.map((s) => {
          const selected = s.id === value
          return (
            <Chip
              key={s.id}
              selected={selected}
              onPress={() => {
                if (!selected) hapticLight()
                onChange(s.id)
              }}
            >
              <AccentDot color={s.color} size={9} />
              <ChipLabel selected={selected}>{s.name}</ChipLabel>
            </Chip>
          )
        })}
      </View>
    </View>
  )
}

export function AssigneePicker({
  spaceId,
  value,
  onChange,
  handoff,
  showLabel = true,
}: {
  spaceId: string | null
  value: readonly string[]
  onChange: (userIds: string[]) => void
  /** Set false where a heading above already names the field. */
  showLabel?: boolean
  /**
   * Set on the edit screen. When the task is yours, tapping someone else
   * asks whether to hand it off or add them too.
   */
  handoff?: {
    callerId: string | null
    taskStatus: string
    onHandoff: (userId: string, name: string, avatarUrl: string | null) => void
  }
}) {
  const { data: roster = [] } = useRoster(spaceId ?? 'all')
  const [prompt, setPrompt] = useState<{ id: string; name: string; avatarUrl: string | null } | null>(null)
  const selectedIds = new Set(value)
  const unassigned = value.length === 0
  const callerIsAssignee = Boolean(handoff?.callerId && value.includes(handoff.callerId))
  return (
    <View layout={field}>
      {showLabel ? <FieldLabel>Assignees</FieldLabel> : null}
      <View layout={chipRow}>
        <Chip
          selected={unassigned}
          onPress={() => {
            if (!unassigned) hapticLight()
            onChange([])
          }}
        >
          <ChipLabel selected={unassigned}>Unassigned</ChipLabel>
        </Chip>
        {roster.map((m) => {
          const profile = m.profile
          if (!profile) return null
          const selected = selectedIds.has(m.user_id)
          return (
            <Chip
              key={m.id}
              selected={selected}
              onPress={() => {
                hapticLight()
                const name = profile.display_name ?? 'Member'
                const decision = handoff
                  ? assigneeTap({
                      callerIsAssignee,
                      taskDone: handoff.taskStatus === 'done',
                      tappedId: m.user_id,
                      callerId: handoff.callerId,
                      alreadySelected: selected,
                    })
                  : selected
                    ? 'remove'
                    : 'add'
                if (decision === 'prompt' && handoff) {
                  setPrompt({ id: m.user_id, name, avatarUrl: profile.avatar_url })
                  return
                }
                setPrompt(null)
                onChange(
                  decision === 'remove' ? value.filter((id) => id !== m.user_id) : [...value, m.user_id],
                )
              }}
            >
              <Avatar name={profile.display_name} uri={profile.avatar_url} size={20} />
              <ChipLabel selected={selected}>{profile.display_name ?? 'Member'}</ChipLabel>
            </Chip>
          )
        })}
      </View>
      {prompt && handoff ? (
        <View layout={chipRow}>
          <Chip
            selected
            onPress={() => {
              handoff.onHandoff(prompt.id, prompt.name, prompt.avatarUrl)
              setPrompt(null)
            }}
          >
            <ChipLabel selected>{`Hand off to ${prompt.name}`}</ChipLabel>
          </Chip>
          <Chip
            selected={false}
            onPress={() => {
              onChange(value.includes(prompt.id) ? [...value] : [...value, prompt.id])
              setPrompt(null)
            }}
          >
            <ChipLabel selected={false}>{`Add ${prompt.name} too`}</ChipLabel>
          </Chip>
        </View>
      ) : null}
    </View>
  )
}

const REPEAT_CHOICES: { value: RepeatChoice; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom' },
]

const CUSTOM_UNITS: { value: RepeatUnit; label: string }[] = [
  { value: 'day', label: 'Days' },
  { value: 'week', label: 'Weeks' },
  { value: 'month', label: 'Months' },
]

function StepperButton({
  icon,
  disabled,
  onPress,
}: {
  icon: 'remove' | 'add'
  disabled: boolean
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: colors.brandSoft, cornerRadius: 18, opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={icon} size={18} color={colors.brandDeep} />
    </Pressable>
  )
}

export function RepeatPicker({
  task,
  finished,
  onChange,
}: {
  task: {
    repeat_unit?: string | null
    repeat_interval?: number | null
    repeat_weekday?: number | null
    due_date: string | null
  }
  /** This occurrence is already done. Editing its rule does not rewrite the next one. */
  finished?: boolean
  onChange: (rule: RepeatRule) => void
}) {
  const colors = useColors()
  const rule = repeatRuleFromTask(task)
  const choice = repeatChoice(rule)
  const showWeekday = rule.unit === 'week'
  const nextLabel = task.due_date ? formatDueDate(nextRecurrenceDate(task.due_date, rule)) : null
  const summary = repeatScheduleCopy(rule, nextLabel, task.due_date != null)

  function choose(next: RepeatChoice) {
    if (next === 'never') {
      onChange({ unit: null, interval: 1, weekday: null })
      return
    }
    if (next === 'daily') {
      onChange({ unit: 'day', interval: 1, weekday: null })
      return
    }
    if (next === 'weekly') {
      onChange({
        unit: 'week',
        interval: 1,
        weekday: rule.unit === 'week' && rule.weekday != null ? rule.weekday : defaultWeekday(task.due_date),
      })
      return
    }
    if (next === 'monthly') {
      onChange({ unit: 'month', interval: 1, weekday: null })
      return
    }
    if (choice === 'custom') return
    const unit = rule.unit ?? 'day'
    onChange({
      unit,
      interval: 2,
      weekday: unit === 'week' ? (rule.weekday ?? defaultWeekday(task.due_date)) : null,
    })
  }

  function setUnit(unit: RepeatUnit) {
    onChange({
      unit,
      interval: rule.interval,
      weekday: unit === 'week' ? (rule.weekday ?? defaultWeekday(task.due_date)) : null,
    })
  }

  return (
    <View layout={field}>
      <OptionChips label="Repeat" options={REPEAT_CHOICES} value={choice} onChange={choose} />
      {choice === 'custom' ? (
        <View layout={field}>
          <FieldLabel>Every</FieldLabel>
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <StepperButton
              icon="remove"
              disabled={rule.interval <= 1}
              onPress={() => {
                if (rule.interval <= 1) return
                onChange({ ...rule, interval: rule.interval - 1 })
              }}
            />
            <Text variant="bodyMedium" center layout={{ minWidth: 24 }}>
              {rule.interval}
            </Text>
            <StepperButton
              icon="add"
              disabled={rule.interval >= 99}
              onPress={() => {
                if (rule.interval >= 99) return
                onChange({ ...rule, interval: rule.interval + 1 })
              }}
            />
          </View>
          <View layout={chipRow}>
            {CUSTOM_UNITS.map((unit) => {
              const selected = rule.unit === unit.value
              return (
                <Chip
                  key={unit.value}
                  selected={selected}
                  onPress={() => {
                    if (!selected) hapticLight()
                    setUnit(unit.value)
                  }}
                >
                  <ChipLabel selected={selected}>{unit.label}</ChipLabel>
                </Chip>
              )
            })}
          </View>
        </View>
      ) : null}
      {showWeekday ? (
        <View layout={field}>
          <FieldLabel>On</FieldLabel>
          <View layout={chipRow}>
            {WEEKDAY_CHOICES.map((day) => {
              const selected = rule.weekday === day.value
              return (
                <Chip
                  key={day.name}
                  selected={selected}
                  onPress={() => {
                    if (!selected) hapticLight()
                    onChange({ ...rule, weekday: day.value })
                  }}
                >
                  <ChipLabel selected={selected}>{day.short}</ChipLabel>
                </Chip>
              )
            })}
          </View>
        </View>
      ) : null}
      {summary ? (
        <Text variant="meta" color={colors.inkSoft}>
          {summary}
        </Text>
      ) : null}
      {finished && rule.unit ? (
        <Text variant="meta" color={colors.inkFaint}>
          This occurrence is finished. The next one keeps its own repeat rule.
        </Text>
      ) : null}
    </View>
  )
}

export function DueDatePicker({
  value,
  onChange,
}: {
  value: string | null
  onChange: (date: string | null) => void
}) {
  const colors = useColors()
  const [show, setShow] = useState(false)
  const label = formatDueDate(value) ?? 'No date'
  const selected = Boolean(value)

  return (
    <View layout={field}>
      <FieldLabel>Due date</FieldLabel>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Chip
          selected={selected}
          onPress={() => {
            hapticLight()
            setShow((v) => !v)
          }}
        >
          <Icon name="calendar-outline" size={16} color={selected ? colors.onBrand : colors.inkSoft} />
          <ChipLabel selected={selected}>{label}</ChipLabel>
        </Chip>
        {value ? (
          // Padding stands in for the original's hitSlop.
          <Pressable
            onPress={() => onChange(null)}
            layout={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.xs }}
          >
            <Text variant="meta" color={colors.priorityHigh}>
              Clear
            </Text>
          </Pressable>
        ) : null}
      </View>

      <DateSpinner visible={show} value={value} onChange={onChange} onClose={() => setShow(false)} />
    </View>
  )
}
