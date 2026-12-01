import { ScrollView, StyleSheet, View } from 'react-native';

import { BOARD_COLUMNS } from '@/lib/desk';
import { colors, radii, spacing } from '@/theme/tokens';
import type { CircleBoardProps } from './circleBoardTypes';
import { ColumnEmpty, ColumnHead, CompletedLink } from './CircleBoardParts';
import { DeskCard } from './DeskCard';
import { useBoardData } from './useBoardData';

/**
 * Desktop circle board on iPad and Mac: Not started, In progress, Done this
 * week. Native has no drag between columns here, so each card's status menu
 * moves it. The web build also drags.
 */
export function CircleBoard({
  tasks,
  agentIds,
  selectedId,
  showSpaceTag = false,
  canWriteTask,
  onOpen,
  onChangeStatus,
  onAdd,
  onOpenCompleted,
}: CircleBoardProps) {
  const { now, columns, places, total, staleInProgress } = useBoardData(tasks);
  return (
    <ScrollView horizontal style={styles.flex} contentContainerStyle={styles.board}>
      {BOARD_COLUMNS.map((column) => {
        const list = columns[column.key];
        return (
          <View key={column.key} style={styles.column}>
            <ColumnHead
              label={column.label}
              count={list.length}
              staleCount={column.key === 'in_progress' ? staleInProgress : undefined}
              onAdd={column.key === 'todo' ? onAdd : undefined}
            />
            <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
              {list.map((task) => (
                <DeskCard
                  key={task.id}
                  task={task}
                  now={now}
                  importance={
                    places[task.id] === undefined ? undefined : { place: places[task.id], total }
                  }
                  agentIds={agentIds}
                  selected={task.id === selectedId}
                      showSpaceTag={showSpaceTag}
                  canWrite={canWriteTask(task.space_id)}
                  onPress={() => onOpen(task.id)}
                  onChangeStatus={(status) => onChangeStatus(task.id, status)}
                />
              ))}
              {list.length === 0 ? <ColumnEmpty column={column.key} /> : null}
              {column.key === 'done' && onOpenCompleted ? (
                <CompletedLink onPress={onOpenCompleted} />
              ) : null}
            </ScrollView>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  board: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  column: {
    flex: 1,
    minWidth: 260,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.hairlineSoft,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 10,
    paddingTop: spacing.md,
  },
  body: { gap: spacing.sm, paddingBottom: 72 },
});
