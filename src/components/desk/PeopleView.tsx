import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { importancePlaces, peopleLoad } from '@/lib/desk';
import type { TaskWithRefs } from '@/lib/types';
import { colors } from '@/theme/tokens';
import { Text } from '../ui/Text';
import { DeskCard } from './DeskCard';
import {
  PersonColumnHeader,
  type PeopleViewProps,
  peopleColumnKey,
  peopleViewStyles as styles,
} from './PeopleViewParts';

/**
 * Who's on what: one column per circle member (agents too). Native has no
 * drag here; reassign and reorder on the web build, or in the side panel.
 */
export function PeopleView({
  tasks,
  members,
  selectedId,
  mediaByTask,
  canWriteTask,
  onOpen,
}: PeopleViewProps) {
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
        <View key={peopleColumnKey(row)} style={styles.column}>
          <PersonColumnHeader row={row} />
          <ScrollView style={styles.flex} contentContainerStyle={styles.list}>
            {row.queue.length ? (
              row.queue.map(card)
            ) : (
              <Text variant="meta" color={colors.inkFaint} style={styles.none}>
                Nothing open
              </Text>
            )}
          </ScrollView>
        </View>
      ))}
      {data.rows.length === 0 ? (
        <Text variant="body" color={colors.inkFaint}>
          No one is in this circle yet.
        </Text>
      ) : null}
    </ScrollView>
  );
}
