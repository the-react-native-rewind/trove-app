import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { Attachment } from '@/data/attachments';
import {
  type DeskMember,
  importancePlaces,
  LOAD_STATE_COPY,
  type PersonLoad,
  type PersonLoadState,
  peopleLoad,
} from '@/lib/desk';
import type { TaskWithRefs } from '@/lib/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { Avatar } from '../ui/Avatar';
import { Text } from '../ui/Text';
import { DeskCard } from './DeskCard';

const STATE_TONE: Record<PersonLoadState, { bg: string; ink: string }> = {
  stalled: { bg: colors.dueSoonSurface, ink: colors.dueSoonInk },
  overloaded: { bg: colors.overdueSurface, ink: colors.priorityHigh },
  idle: { bg: colors.surfaceAlt, ink: colors.inkFaint },
  waiting: { bg: colors.surfaceAlt, ink: colors.inkSoft },
  steady: { bg: colors.brandSoft, ink: colors.brandDeep },
};

/**
 * Who's on what: one row per circle member (agents too), with what they
 * have in progress and what is next, so overload, idle hands and stalled
 * work show at a glance.
 */
export function PeopleView({
  tasks,
  members,
  selectedId,
  mediaByTask,
  canWriteTask,
  onOpen,
}: {
  tasks: TaskWithRefs[];
  members: DeskMember[];
  selectedId: string | null;
  mediaByTask?: Record<string, Attachment[]>;
  canWriteTask: (spaceId: string) => boolean;
  onOpen: (id: string) => void;
}) {
  const data = useMemo(() => {
    const now = new Date();
    return { now, rows: peopleLoad(tasks, members, now), ...importancePlaces(tasks) };
  }, [tasks, members]);
  const agentIds = useMemo(
    () => new Set(members.filter((m) => m.isAgent).map((m) => m.userId)),
    [members],
  );

  function card(task: TaskWithRefs) {
    return (
      <DeskCard
        key={task.id}
        task={task}
        now={data.now}
        importance={
          data.places[task.id] === undefined
            ? undefined
            : { place: data.places[task.id], total: data.total }
        }
        agentIds={agentIds}
        selected={task.id === selectedId}
        showProgressTag
        canWrite={canWriteTask(task.space_id)}
        media={mediaByTask?.[task.id]}
        onPress={() => onOpen(task.id)}
      />
    );
  }

  return (
    <ScrollView horizontal style={styles.flex} contentContainerStyle={styles.board}>
      {data.rows.map((row) => (
        <PersonColumn key={row.member?.userId ?? 'unassigned'} row={row} renderCard={card} />
      ))}
      {data.rows.length === 0 ? (
        <Text variant="body" color={colors.inkFaint}>
          No one is in this circle yet.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function PersonColumn({
  row,
  renderCard,
}: {
  row: PersonLoad;
  renderCard: (task: TaskWithRefs) => React.ReactNode;
}) {
  const tone = STATE_TONE[row.state];
  const name = row.member?.name ?? 'Unassigned';
  return (
    <View style={styles.column}>
      <View style={styles.personHead}>
        {row.member ? (
          <View>
            <Avatar name={row.member.name} uri={row.member.avatarUrl} size={36} />
            {row.member.isAgent ? (
              <View style={styles.agentBadge}>
                <Ionicons name="sparkles" size={9} color={colors.onBrand} />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.nobody}>
            <Ionicons name="person-add-outline" size={16} color={colors.inkFaint} />
          </View>
        )}
        <View style={styles.personText}>
          <Text variant="bodyMedium" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="meta" color={colors.inkFaint}>
            {row.member?.isAgent ? 'Agent' : row.member ? 'Person' : 'Needs an owner'}
          </Text>
        </View>
        {row.member ? (
          <View style={[styles.state, { backgroundColor: tone.bg }]}>
            <Text variant="meta" color={tone.ink}>
              {LOAD_STATE_COPY[row.state]}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.counts}>
        <Count icon="play-circle-outline" value={row.counts.inProgress} label="in progress" />
        <Count icon="ellipse-outline" value={row.counts.todo} label="to do" />
        {row.counts.overdue ? (
          <Count icon="alert-circle-outline" value={row.counts.overdue} label="overdue" ink={colors.priorityHigh} />
        ) : null}
        {row.counts.stale ? (
          <Count icon="hourglass-outline" value={row.counts.stale} label="quiet" ink={colors.dueSoonInk} />
        ) : null}
        <Count icon="checkmark-circle-outline" value={row.counts.doneThisWeek} label="done this week" ink={colors.brandDeep} />
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.list}>
        {row.queue.length ? (
          row.queue.map(renderCard)
        ) : (
          <Text variant="meta" color={colors.inkFaint} style={styles.none}>
            Nothing open
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

function Count({
  icon,
  value,
  label,
  ink = colors.inkSoft,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
  label: string;
  ink?: string;
}) {
  return (
    <View style={styles.count} accessibilityLabel={`${value} ${label}`}>
      <Ionicons name={icon} size={13} color={ink} />
      <Text variant="meta" color={ink}>
        {value} {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  board: {
    flexGrow: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  column: {
    width: 300,
    flexShrink: 0,
    gap: spacing.md,
    backgroundColor: 'rgba(247, 240, 225, 0.65)',
    borderWidth: 1,
    borderColor: colors.hairlineSoft,
    borderRadius: radii.lg,
    paddingHorizontal: 10,
    paddingTop: spacing.md,
  },
  personHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  personText: { flex: 1, minWidth: 0 },
  agentBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.honey,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nobody: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  state: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: 3,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  list: { gap: spacing.sm, paddingBottom: 72 },
  none: { paddingVertical: spacing.sm, paddingHorizontal: spacing.xs },
});
