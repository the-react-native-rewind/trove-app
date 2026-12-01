import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useRoster } from '@/data/members';
import { normalizeStatus } from '@/lib/board';
import { formatDueDate, toDateString } from '@/lib/format';
import { hapticLight } from '@/lib/haptics';
import {
  defaultWeekday,
  nextOccurrenceDate,
  repeatChoice,
  type RepeatChoice,
  type RepeatRule,
  repeatRuleFromTask,
  repeatScheduleCopy,
  type RepeatUnit,
  WEEKDAY_CHOICES,
} from '@/lib/recurrence';
import type { TaskStatus, TaskWithRefs } from '@/lib/types';
import { colors, fonts, radii, spacing } from '@/theme/tokens';
import { DateSpinner } from '../DateSpinner';
import { Avatar } from '../ui/Avatar';
import { Text } from '../ui/Text';
import { statusColor } from './DeskCard';

type FieldKey = 'status' | 'assignees' | 'due' | 'repeat';

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
];

const REPEAT_OPTIONS: { value: RepeatChoice; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom…' },
];

const UNITS: { value: RepeatUnit; label: string }[] = [
  { value: 'day', label: 'days' },
  { value: 'week', label: 'weeks' },
  { value: 'month', label: 'months' },
];

function shiftDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateString(date);
}

/**
 * Status, assignees, due date and repeat as compact dropdowns, two per row,
 * for the desktop side panel.
 */
export function PanelFields({
  task,
  onStatus,
  onAssignees,
  onDueDate,
  onRepeat,
}: {
  task: TaskWithRefs;
  onStatus: (status: TaskStatus) => void;
  onAssignees: (ids: string[]) => void;
  onDueDate: (date: string | null) => void;
  onRepeat: (rule: RepeatRule) => void;
}) {
  const [open, setOpen] = useState<FieldKey | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const { data: roster = [] } = useRoster(task.space_id);
  const status = normalizeStatus(task.status);
  const assigneeIds = task.assignees.map((person) => person.id);
  const rule = repeatRuleFromTask(task);
  const choice = repeatChoice(rule);
  const nextLabel = task.due_date
    ? formatDueDate(nextOccurrenceDate(task.due_date, rule, toDateString(new Date())))
    : null;
  const repeatHelp = repeatScheduleCopy(rule, nextLabel, task.due_date != null);
  const showWeekday = rule.unit === 'week' && task.due_date != null;

  function toggle(key: FieldKey) {
    hapticLight();
    setPickingDate(false);
    setOpen((current) => (current === key ? null : key));
  }

  function chooseRepeat(next: RepeatChoice) {
    if (next === 'never') onRepeat({ unit: null, interval: 1, weekday: null });
    else if (next === 'daily') onRepeat({ unit: 'day', interval: 1, weekday: null });
    else if (next === 'weekly')
      onRepeat({
        unit: 'week',
        interval: 1,
        weekday:
          rule.unit === 'week' && rule.weekday != null
            ? rule.weekday
            : defaultWeekday(task.due_date),
      });
    else if (next === 'monthly') onRepeat({ unit: 'month', interval: 1, weekday: null });
    else if (choice !== 'custom') {
      const unit = rule.unit ?? 'day';
      onRepeat({
        unit,
        interval: 2,
        weekday: unit === 'week' ? (rule.weekday ?? defaultWeekday(task.due_date)) : null,
      });
    }
  }

  const statusLabel =
    STATUS_OPTIONS.find((option) => option.value === status)?.label ?? 'Not started';
  const assigneeSummary =
    task.assignees.length === 0
      ? 'Unassigned'
      : task.assignees.length === 1
        ? (task.assignees[0].display_name ?? 'Member')
        : `${task.assignees.length} people`;

  return (
    <View style={styles.grid}>
      <View style={[styles.row, (open === 'status' || open === 'assignees') && styles.rowOpen]}>
        <Select
          label="Status"
          open={open === 'status'}
          onToggle={() => toggle('status')}
          value={
            <>
              <View style={[styles.dot, { backgroundColor: statusColor(status) }]} />
              <Text style={styles.value} numberOfLines={1}>
                {statusLabel}
              </Text>
            </>
          }
        >
          {STATUS_OPTIONS.map((option) => (
            <Option
              key={option.value}
              selected={option.value === status}
              onPress={() => {
                setOpen(null);
                if (option.value !== status) onStatus(option.value);
              }}
            >
              <View style={[styles.dot, { backgroundColor: statusColor(option.value) }]} />
              <Text style={styles.optionText}>{option.label}</Text>
            </Option>
          ))}
        </Select>

        <Select
          label="Assignees"
          open={open === 'assignees'}
          onToggle={() => toggle('assignees')}
          value={
            <>
              {task.assignees.length ? (
                <View style={styles.avatars}>
                  {task.assignees.slice(0, 3).map((person, index) => (
                    <View
                      key={person.id}
                      style={[styles.avatarRing, index > 0 && styles.avatarOverlap]}
                    >
                      <Avatar name={person.display_name} uri={person.avatar_url} size={20} />
                    </View>
                  ))}
                </View>
              ) : (
                <Ionicons name="person-add-outline" size={15} color={colors.inkFaint} />
              )}
              <Text style={styles.value} numberOfLines={1}>
                {assigneeSummary}
              </Text>
            </>
          }
        >
          <Option selected={assigneeIds.length === 0} onPress={() => onAssignees([])}>
            <Ionicons name="person-remove-outline" size={16} color={colors.inkFaint} />
            <Text style={styles.optionText}>Unassigned</Text>
          </Option>
          {roster.map((member) => {
            const on = assigneeIds.includes(member.user_id);
            return (
              <Option
                key={member.user_id}
                selected={on}
                multi
                onPress={() =>
                  onAssignees(
                    on
                      ? assigneeIds.filter((id) => id !== member.user_id)
                      : [...assigneeIds, member.user_id],
                  )
                }
              >
                <Avatar
                  name={member.profile?.display_name}
                  uri={member.profile?.avatar_url}
                  size={22}
                />
                <Text style={styles.optionText} numberOfLines={1}>
                  {member.profile?.display_name ?? 'Member'}
                  {member.is_agent ? ' · Agent' : ''}
                </Text>
              </Option>
            );
          })}
        </Select>
      </View>

      <View style={[styles.row, (open === 'due' || open === 'repeat') && styles.rowOpen]}>
        <Select
          label="Due date"
          open={open === 'due'}
          onToggle={() => toggle('due')}
          value={
            <>
              <Ionicons
                name="calendar-outline"
                size={15}
                color={task.due_date ? colors.ink : colors.inkFaint}
              />
              <Text style={[styles.value, !task.due_date && styles.placeholder]} numberOfLines={1}>
                {formatDueDate(task.due_date) ?? 'No date'}
              </Text>
            </>
          }
        >
          {[
            { label: 'Today', date: shiftDays(0) },
            { label: 'Tomorrow', date: shiftDays(1) },
            { label: 'In a week', date: shiftDays(7) },
          ].map((quick) => (
            <Option
              key={quick.label}
              selected={task.due_date === quick.date}
              onPress={() => {
                setOpen(null);
                onDueDate(quick.date);
              }}
            >
              <Text style={styles.optionText}>{quick.label}</Text>
            </Option>
          ))}
          <Option selected={false} onPress={() => setPickingDate((on) => !on)}>
            <Text style={styles.optionText}>Pick a date…</Text>
          </Option>
          {pickingDate ? (
            <View style={styles.datePick}>
              <DateSpinner
                visible
                value={task.due_date}
                onChange={(date) => {
                  onDueDate(date);
                  setOpen(null);
                  setPickingDate(false);
                }}
                onClose={() => setPickingDate(false)}
              />
            </View>
          ) : null}
          {task.due_date ? (
            <Option
              selected={false}
              onPress={() => {
                setOpen(null);
                onDueDate(null);
              }}
            >
              <Text style={[styles.optionText, { color: colors.priorityHigh }]}>Clear date</Text>
            </Option>
          ) : null}
        </Select>

        <Select
          label="Repeat"
          open={open === 'repeat'}
          onToggle={() => toggle('repeat')}
          value={
            <>
              <Ionicons name="repeat" size={15} color={rule.unit ? colors.ink : colors.inkFaint} />
              <Text style={[styles.value, !rule.unit && styles.placeholder]} numberOfLines={1}>
                {choice === 'custom'
                  ? `Every ${rule.interval} ${UNITS.find((u) => u.value === rule.unit)?.label ?? 'days'}`
                  : (REPEAT_OPTIONS.find((option) => option.value === choice)?.label ?? 'Never')}
              </Text>
            </>
          }
          help={repeatHelp}
        >
          {REPEAT_OPTIONS.map((option) => (
            <Option
              key={option.value}
              selected={option.value === choice}
              onPress={() => {
                if (option.value !== 'custom') setOpen(null);
                chooseRepeat(option.value);
              }}
            >
              <Text style={styles.optionText}>{option.label}</Text>
            </Option>
          ))}
          {choice === 'custom' ? (
            <View style={styles.custom}>
              <Text style={styles.small}>Every</Text>
              <MiniButton
                icon="remove"
                disabled={rule.interval <= 1}
                onPress={() => onRepeat({ ...rule, interval: rule.interval - 1 })}
              />
              <Text style={styles.optionText}>{rule.interval}</Text>
              <MiniButton
                icon="add"
                disabled={rule.interval >= 99}
                onPress={() => onRepeat({ ...rule, interval: rule.interval + 1 })}
              />
              {UNITS.map((unit) => (
                <Pressable
                  key={unit.value}
                  onPress={() =>
                    onRepeat({
                      unit: unit.value,
                      interval: rule.interval,
                      weekday:
                        unit.value === 'week'
                          ? (rule.weekday ?? defaultWeekday(task.due_date))
                          : null,
                    })
                  }
                  style={[styles.unit, rule.unit === unit.value && styles.unitOn]}
                >
                  <Text
                    style={[styles.small, rule.unit === unit.value && { color: colors.onBrand }]}
                  >
                    {unit.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {showWeekday ? (
            <View style={styles.custom}>
              <Text style={styles.small}>On</Text>
              {WEEKDAY_CHOICES.map((day) => (
                <Pressable
                  key={day.name}
                  onPress={() => onRepeat({ ...rule, weekday: day.value })}
                  accessibilityLabel={day.name}
                  style={[styles.unit, rule.weekday === day.value && styles.unitOn]}
                >
                  <Text
                    style={[styles.small, rule.weekday === day.value && { color: colors.onBrand }]}
                  >
                    {day.short}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Select>
      </View>
    </View>
  );
}

function Select({
  label,
  value,
  open,
  onToggle,
  help,
  children,
}: {
  label: string;
  value: ReactNode;
  open: boolean;
  onToggle: () => void;
  help?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={[styles.cell, open && styles.cellOpen]}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        style={[styles.select, open && styles.selectOpen]}
      >
        {value}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.inkSoft} />
      </Pressable>
      {help ? (
        <Text style={styles.help} numberOfLines={2}>
          {help}
        </Text>
      ) : null}
      {open ? <View style={styles.popover}>{children}</View> : null}
    </View>
  );
}

function Option({
  selected,
  multi = false,
  onPress,
  children,
}: {
  selected: boolean;
  multi?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'button'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      style={({ pressed }) => [styles.option, pressed && styles.optionHover]}
    >
      {children}
      <View style={styles.flex} />
      {multi ? (
        <Ionicons
          name={selected ? 'checkbox' : 'square-outline'}
          size={17}
          color={selected ? colors.brand : colors.inkFaint}
        />
      ) : selected ? (
        <Ionicons name="checkmark" size={16} color={colors.brand} />
      ) : null}
    </Pressable>
  );
}

function MiniButton({
  icon,
  disabled,
  onPress,
}: {
  icon: 'add' | 'remove';
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => !disabled && onPress()}
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Increase interval' : 'Decrease interval'}
      style={[styles.mini, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={14} color={colors.brandDeep} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { gap: spacing.md, zIndex: 20 },
  row: { flexDirection: 'row', gap: spacing.md, zIndex: 1 },
  rowOpen: { zIndex: 30 },
  cell: { flex: 1, minWidth: 0, gap: 5 },
  cellOpen: { zIndex: 40 },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.button - 2,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surfaceAlt,
  },
  selectOpen: { borderColor: colors.brand },
  value: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
  },
  placeholder: { color: colors.inkFaint },
  help: {
    fontFamily: fonts.bodyRegular,
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.inkFaint,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  avatars: { flexDirection: 'row' },
  avatarRing: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.surfaceAlt,
  },
  avatarOverlap: { marginLeft: -7 },
  popover: {
    position: 'absolute',
    top: 62,
    left: 0,
    right: 0,
    minWidth: 200,
    paddingVertical: spacing.xs,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    shadowColor: '#1C1812',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  optionHover: { backgroundColor: colors.surfaceAlt },
  optionText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    color: colors.ink,
    flexShrink: 1,
  },
  datePick: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  custom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineSoft,
  },
  small: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12.5,
    color: colors.inkSoft,
  },
  unit: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  unitOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  mini: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
  },
  disabled: { opacity: 0.4 },
});
