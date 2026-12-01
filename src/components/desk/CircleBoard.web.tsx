import { type CSSProperties, useState } from 'react';

import { BOARD_COLUMNS, type BoardColumnKey } from '@/lib/desk';
import { normalizeStatus } from '@/lib/board';
import { colors, radii } from '@/theme/tokens';
import type { CircleBoardProps } from './circleBoardTypes';
import { ColumnEmpty, ColumnHead, CompletedLink } from './CircleBoardParts';
import { DeskCard } from './DeskCard';
import { useBoardData } from './useBoardData';

/**
 * Desktop circle board on the web: Not started, In progress, Done this week.
 * Drag a card to another column to change its status (HTML5 drag and drop),
 * or use the status menu on the card.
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
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<BoardColumnKey | null>(null);

  return (
    <div style={styles.board}>
      {BOARD_COLUMNS.map((column) => {
        const list = columns[column.key];
        const isOver = overCol === column.key && draggingId !== null;
        return (
          <div
            key={column.key}
            onDragOver={(e) => {
              if (!draggingId) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (overCol !== column.key) setOverCol(column.key);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setOverCol((current) => (current === column.key ? null : current));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain');
              setOverCol(null);
              setDraggingId(null);
              const task = tasks.find((item) => item.id === id);
              if (!task || normalizeStatus(task.status) === column.status) return;
              onChangeStatus(id, column.status);
            }}
            style={{
              ...styles.column,
              backgroundColor: isOver ? colors.brandSoft : 'rgba(247, 240, 225, 0.65)',
              borderColor: isOver ? colors.brand : colors.hairlineSoft,
            }}
          >
            <ColumnHead
              label={column.label}
              count={list.length}
              staleCount={column.key === 'in_progress' ? staleInProgress : undefined}
              onAdd={column.key === 'todo' ? onAdd : undefined}
            />
            <div style={styles.body}>
              {list.map((task) => {
                const canWrite = canWriteTask(task.space_id);
                return (
                  <div
                    key={task.id}
                    draggable={canWrite}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', task.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggingId(task.id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setOverCol(null);
                    }}
                    style={{
                      cursor: canWrite ? 'grab' : 'default',
                      opacity: draggingId === task.id ? 0.4 : 1,
                      transition: 'opacity 120ms ease',
                      borderRadius: radii.sm + 2,
                    }}
                  >
                    <DeskCard
                      task={task}
                      now={now}
                      importance={
                        places[task.id] === undefined ? undefined : { place: places[task.id], total }
                      }
                      agentIds={agentIds}
                      selected={task.id === selectedId}
                      showSpaceTag={showSpaceTag}
                      canWrite={canWrite}
                      onPress={() => onOpen(task.id)}
                      onChangeStatus={(status) => onChangeStatus(task.id, status)}
                    />
                  </div>
                );
              })}
              {list.length === 0 ? <ColumnEmpty column={column.key} /> : null}
              {column.key === 'done' && onOpenCompleted ? (
                <CompletedLink onPress={onOpenCompleted} />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  board: {
    display: 'flex',
    gap: 16,
    padding: '8px 24px 24px',
    flex: 1,
    minHeight: 0,
    width: '100%',
    boxSizing: 'border-box',
    overflowX: 'auto',
    alignItems: 'stretch',
  },
  column: {
    flex: '1 1 0',
    minWidth: 240,
    borderRadius: radii.lg,
    border: '1px solid',
    padding: '12px 10px 10px',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    boxSizing: 'border-box',
    transition: 'background-color 120ms ease, border-color 120ms ease',
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    overflowY: 'auto',
    flex: 1,
    minHeight: 0,
    paddingBottom: 72,
  },
};
