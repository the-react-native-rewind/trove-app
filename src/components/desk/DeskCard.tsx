import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dueBand, isDuePressing, normalizeStatus } from '@/lib/board';
import { isStale, staleLabel } from '@/lib/desk';
import { formatDueDate } from '@/lib/format';
import { hapticLight } from '@/lib/haptics';
import { taskRepeats } from '@/lib/recurrence';
import type { TaskStatus, TaskWithRefs } from '@/lib/types';
import { colors, fonts, heatColor, radii, spacing } from '@/theme/tokens';
import { Avatar } from '../ui/Avatar';
import { SpaceTag } from '../ui/Indicators';
import { Text } from '../ui/Text';
import { SubstepProgress } from '../Substeps';
import { substepProgressLabel } from '@/lib/substeps';

const STATUS_CHOICES: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'Not started' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'done', label: 'Done' },
];

export function statusColor(status: string): string {
  const normal = normalizeStatus(status);
  if (normal === 'in_progress') return colors.honey;
  if (normal === 'done') return colors.brand;
  return colors.inkFaint;
}

export type DeskCardProps = {
  task: TaskWithRefs;
  /** Place in the circle's chosen order, for the importance dot. Omitted for done work. */
  importance?: { place: number; total: number };
  agentIds: ReadonlySet<string>;
  selected?: boolean;
  showSpaceTag?: boolean;
  canWrite: boolean;
  onPress: () => void;
  onChangeStatus?: (status: TaskStatus) => void;
  now?: Date;
};

/**
 * The dense card the desktop board and people view use. Everything a
 * manager scans for sits on one line: who, when, how important, whether it
 * repeats, and whether it has gone quiet.
 */
export function DeskCard({
  task,
  importance,
  agentIds,
  selected = false,
  showSpaceTag = false,
  canWrite,
  onPress,
  onChangeStatus,
  now,
}: DeskCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const status = normalizeStatus(task.status);
  const done = status === 'done';
  const band = dueBand(task, now);
  const overdue = band === 'overdue';
  const comingUp = isDuePressing(band) && !overdue;
  const due = formatDueDate(task.due_date);
  const dueInk = overdue ? colors.priorityHigh : comingUp ? colors.dueSoonInk : colors.inkFaint;
  const stale = isStale(task, now);
  const repeats = taskRepeats(task);
  const people = task.assignees.slice(0, 4);
  const extra = task.assignees.length - people.length;

  const label = [
    task.title,
    STATUS_CHOICES.find((choice) => choice.key === status)?.label,
    task.assignees.length
      ? `Assigned to ${task.assignees.map((p) => p.display_name ?? 'Member').join(', ')}`
      : 'Unassigned',
    due ? `Due ${due}` : null,
    repeats ? 'Repeats' : null,
    substepProgressLabel(task),
    stale ? `No updates for ${staleLabel(task, now).replace('Quiet ', '')}` : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <View
      style={[
        styles.card,
        overdue && styles.overdue,
        comingUp && styles.comingUp,
        selected && styles.selected,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        style={styles.body}
      >
        <View style={styles.titleRow}>
          {importance && !done ? (
            <View
              style={[styles.heat, { backgroundColor: heatColor(importance.place, importance.total) }]}
              accessibilityElementsHidden
            />
          ) : null}
          <Text
            variant="bodyMedium"
            numberOfLines={2}
            color={done ? colors.inkFaint : colors.ink}
            style={[styles.title, done && styles.titleDone]}
          >
            {task.title}
          </Text>
        </View>

        {showSpaceTag && task.space ? (
          <View style={styles.row}>
            <SpaceTag name={task.space.name} color={task.space.color} />
          </View>
        ) : null}

        <View style={styles.meta}>
          {people.length > 0 ? (
            <View style={styles.avatars}>
              {people.map((person, index) => (
                <View
                  key={person.id}
                  style={[styles.avatarRing, index > 0 && styles.avatarOverlap, { zIndex: 10 - index }]}
                >
                  <Avatar name={person.display_name} uri={person.avatar_url} size={20} />
                  {agentIds.has(person.id) ? (
                    <View style={styles.agentBadge}>
                      <Ionicons name="sparkles" size={7} color={colors.onBrand} />
                    </View>
                  ) : null}
                </View>
              ))}
              {extra > 0 ? (
                <Text variant="meta" color={colors.inkFaint} style={styles.extra}>
                  +{extra}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.unassigned}>
              <Ionicons name="person-add-outline" size={12} color={colors.inkFaint} />
            </View>
          )}

          {due ? (
            <View style={styles.metaItem}>
              <Ionicons name={comingUp ? 'alarm-outline' : 'calendar-outline'} size={12} color={dueInk} />
              <Text style={[styles.small, { color: dueInk }]}>{due}</Text>
            </View>
          ) : null}

          <SubstepProgress task={task} textStyle={styles.small} iconSize={12} />

          {repeats ? (
            <View style={styles.metaItem} accessibilityLabel="Repeats">
              <Ionicons name="repeat" size={13} color={colors.inkFaint} />
            </View>
          ) : null}

          {task.project ? (
            <View style={[styles.metaItem, styles.shrink]}>
              <Ionicons name="folder-outline" size={11} color={colors.inkFaint} />
              <Text style={styles.small} numberOfLines={1}>
                {task.project.name}
              </Text>
            </View>
          ) : null}

          {stale ? (
            <View style={styles.stale}>
              <Ionicons name="hourglass-outline" size={10} color={colors.dueSoonInk} />
              <Text style={[styles.small, { color: colors.dueSoonInk }]}>{staleLabel(task, now)}</Text>
            </View>
          ) : null}

          <View style={styles.spacer} />

          {canWrite && onChangeStatus ? (
            <Pressable
              onPress={() => {
                hapticLight();
                setMenuOpen((open) => !open);
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Change status"
              style={[styles.statusBtn, menuOpen && styles.statusBtnOpen]}
            >
              <View style={[styles.statusDot, { backgroundColor: statusColor(task.status) }]} />
              <Ionicons name="chevron-down" size={11} color={colors.inkSoft} />
            </Pressable>
          ) : null}
        </View>
      </Pressable>

      {menuOpen && onChangeStatus ? (
        <View style={styles.menu}>
          {STATUS_CHOICES.map((choice) => {
            const on = choice.key === status;
            return (
              <Pressable
                key={choice.key}
                onPress={() => {
                  setMenuOpen(false);
                  if (!on) onChangeStatus(choice.key);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.menuChip, on && styles.menuChipOn]}
              >
                <View style={[styles.statusDot, { backgroundColor: statusColor(choice.key) }]} />
                <Text style={[styles.small, { color: on ? colors.onBrand : colors.inkSoft }]}>
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm + 2,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  overdue: { borderColor: colors.overdueBorder },
  comingUp: { borderColor: colors.dueSoonBorder },
  selected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  body: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  heat: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  title: { flex: 1, fontSize: 14.5, lineHeight: 20 },
  titleDone: { textDecorationLine: 'line-through' },
  row: { flexDirection: 'row' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 22 },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  avatarRing: { borderRadius: 12, borderWidth: 1.5, borderColor: colors.surface },
  avatarOverlap: { marginLeft: -7 },
  agentBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.honey,
    borderWidth: 1,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extra: { marginLeft: spacing.xs },
  unassigned: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  shrink: { flexShrink: 1, minWidth: 0 },
  small: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 15, color: colors.inkFaint },
  stale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.dueSoonSurface,
  },
  spacer: { flex: 1 },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  statusBtnOpen: { backgroundColor: colors.surfaceAlt },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  menu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm + 2,
  },
  menuChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surfaceAlt,
  },
  menuChipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
});
