import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Attachment } from '@/data/attachments';
import { substepProgressLabel } from '@/lib/substeps';
import { dueBand, isDuePressing, normalizeStatus } from '@/lib/board';
import { cardNotes, isStale, isUntouched, staleLabel, untouchedLabel } from '@/lib/desk';
import { formatDueDate } from '@/lib/format';
import { taskRepeats } from '@/lib/recurrence';
import type { TaskWithRefs } from '@/lib/types';
import { colors, fonts, heatColor, radii, spacing } from '@/theme/tokens';
import { Avatar } from '../ui/Avatar';
import { InProgressTag, SpaceTag } from '../ui/Indicators';
import { UntouchedTag } from '../ui/UntouchedTag';
import { Text } from '../ui/Text';
import { SubstepProgress } from '../Substeps';

const STATUS_LABELS: { key: string; label: string }[] = [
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
  /** The people view mixes statuses in one list, so it marks in-progress work. */
  showProgressTag?: boolean;
  /** Off inside a project's own panel, where the project name is redundant. */
  showProject?: boolean;
  /** Kept for callers; status changes by drag (web) or in the side panel. */
  canWrite: boolean;
  onPress: () => void;
  /** The task's photos and videos; the first photo shows above the title. */
  media?: Attachment[];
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
  showProgressTag = false,
  showProject = true,
  onPress,
  media,
  now,
}: DeskCardProps) {
  const status = normalizeStatus(task.status);
  const done = status === 'done';
  const band = dueBand(task, now);
  const overdue = band === 'overdue';
  const comingUp = isDuePressing(band) && !overdue;
  const due = formatDueDate(task.due_date);
  const dueInk = overdue ? colors.priorityHigh : comingUp ? colors.dueSoonInk : colors.inkFaint;
  const stale = isStale(task, now);
  const untouched = isUntouched(task, now);
  const repeats = taskRepeats(task);
  const notes = cardNotes(task.description);
  // Browsers can't draw HEIC (a few old iPhone uploads), so skip those on web.
  const cover = media?.find(
    (item) =>
      item.media_type === 'image' &&
      item.url &&
      !(Platform.OS === 'web' && /\.hei[cf]$/i.test(item.path)),
  );
  const people = task.assignees.slice(0, 4);
  const extra = task.assignees.length - people.length;

  const label = [
    task.title,
    STATUS_LABELS.find((choice) => choice.key === status)?.label,
    task.assignees.length
      ? `Assigned to ${task.assignees.map((p) => p.display_name ?? 'Member').join(', ')}`
      : 'Unassigned',
    due ? `Due ${due}` : null,
    repeats ? 'Repeats' : null,
    substepProgressLabel(task),
    stale ? `No updates for ${staleLabel(task, now).replace('Quiet ', '')}` : null,
    untouched ? `Not started, ${untouchedLabel(task, now)}` : null,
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
      >
        {cover?.url ? (
          // pointerEvents none keeps the web drag on the card, not the <img>.
          <View style={styles.cover} pointerEvents="none">
            <Image
              source={{ uri: cover.url }}
              style={styles.coverImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={cover.id}
              transition={120}
              accessibilityLabel="Task photo"
            />
          </View>
        ) : null}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            {importance && !done ? (
              <View
                style={[
                  styles.heat,
                  {
                    backgroundColor: heatColor(importance.place, importance.total),
                  },
                ]}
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

          {notes ? (
            <Text style={styles.notes} numberOfLines={2} ellipsizeMode="tail">
              {notes}
            </Text>
          ) : null}

          {showSpaceTag && task.space ? (
            <View style={styles.row}>
              <SpaceTag name={task.space.name} color={task.space.color} />
            </View>
          ) : null}

          <View style={styles.meta}>
            {showProgressTag && status === 'in_progress' ? <InProgressTag /> : null}
            {people.length > 0 ? (
              <View style={styles.avatars}>
                {people.map((person, index) => (
                  <View
                    key={person.id}
                    style={[
                      styles.avatarRing,
                      index > 0 && styles.avatarOverlap,
                      { zIndex: 10 - index },
                    ]}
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
                <Ionicons
                  name={comingUp ? 'alarm-outline' : 'calendar-outline'}
                  size={12}
                  color={dueInk}
                />
                <Text style={[styles.small, { color: dueInk }]}>{due}</Text>
              </View>
            ) : null}

            <SubstepProgress task={task} textStyle={styles.small} iconSize={12} />

            {repeats ? (
              <View style={styles.metaItem} accessibilityLabel="Repeats">
                <Ionicons name="repeat" size={13} color={colors.inkFaint} />
              </View>
            ) : null}

            {showProject && task.project ? (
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
                <Text style={[styles.small, { color: colors.dueSoonInk }]}>
                  {staleLabel(task, now)}
                </Text>
              </View>
            ) : null}

          {untouched ? <UntouchedTag label={untouchedLabel(task, now)} /> : null}
          </View>
        </View>
      </Pressable>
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
  // Full-bleed photo: the card's top radius inside the border, square bottom.
  cover: {
    width: '100%',
    aspectRatio: 1.8,
    maxHeight: 180,
    overflow: 'hidden',
    borderTopLeftRadius: radii.sm + 1,
    borderTopRightRadius: radii.sm + 1,
    backgroundColor: colors.surfaceAlt,
  },
  coverImage: { width: '100%', height: '100%' },
  body: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  heat: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  title: { flex: 1, fontSize: 14.5, lineHeight: 20 },
  titleDone: { textDecorationLine: 'line-through' },
  row: { flexDirection: 'row' },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 22,
  },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  avatarRing: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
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
  small: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 15,
    color: colors.inkFaint,
  },
  stale: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.dueSoonSurface,
  },
  notes: {
    fontFamily: fonts.bodyRegular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.inkSoft,
    marginTop: -4,
  },
});
