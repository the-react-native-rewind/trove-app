import { type CSSProperties, Fragment, useState } from 'react';

import { normalizeStatus } from '@/lib/board';
import { BOARD_COLUMNS, type BoardColumnKey, type BoardDrop, planBoardDrop, pressingCount } from '@/lib/desk';
import { colors, fonts, radii } from '@/theme/tokens';
import type { CircleBoardProps } from './circleBoardTypes';
import { ColumnEmpty, ColumnHead, CompletedLink } from './CircleBoardParts';
import { DeskCard } from './DeskCard';
import { useBoardData } from './useBoardData';

type Over = { column: BoardColumnKey; drop: BoardDrop };

/**
 * Desktop circle board on the web: Not started, In progress, Done this week.
 * Drag a card to another column to change its status. Drag it up or down
 * to set the shared manual order the phone list uses; cards placed by a
 * pressing due date stay on top, so a drop line never goes among them.
 * The side panel also changes status.
 */
export function CircleBoard({
  tasks,
  agentIds,
  selectedId,
  mediaByTask,
  showSpaceTag = false,
  canWriteTask,
  canReorderTask = () => false,
  onOpen,
  onChangeStatus,
  onDropTask,
  onAdd,
  onOpenCompleted,
}: CircleBoardProps) {
  const { now, columns, places, total, staleInProgress } = useBoardData(tasks);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const dragged = draggingId ? tasks.find((task) => task.id === draggingId) ?? null : null;

  /** Insertion slot among the column's cards (the dragged card excluded) for a pointer at clientY. */
  function slotAt(columnEl: HTMLElement, clientY: number): number {
    const cards = [...columnEl.querySelectorAll<HTMLElement>('[data-card-id]')].filter(
      (el) => el.dataset.cardId !== draggingId,
    );
    let slot = 0;
    for (const el of cards) {
      const rect = el.getBoundingClientRect();
      if (clientY > rect.top + rect.height / 2) slot += 1;
    }
    return slot;
  }

  function planFor(columnKey: BoardColumnKey, columnEl: HTMLElement, clientY: number): BoardDrop | null {
    if (!dragged) return null;
    const column = BOARD_COLUMNS.find((c) => c.key === columnKey)!;
    return planBoardDrop({
      column: columns[columnKey],
      dragged,
      rawIndex: slotAt(columnEl, clientY),
      sameColumn: normalizeStatus(dragged.status) === column.status,
      ordered: columnKey !== 'done',
      canReorder: canReorderTask(dragged.space_id),
      peers: tasks,
      now,
    });
  }

  function endDrag() {
    setDraggingId(null);
    setOver(null);
  }

  return (
    <div style={styles.board}>
      {BOARD_COLUMNS.map((column) => {
        const list = columns[column.key];
        const overHere = over?.column === column.key && draggingId !== null ? over.drop : null;
        const rest = list.filter((task) => task.id !== draggingId);
        const pressing = column.key === 'done' ? 0 : pressingCount(list, now);
        const showDivider = pressing > 0 && pressing < list.length;
        let restIndex = 0;
        return (
          <div
            key={column.key}
            onDragOver={(e) => {
              if (!draggingId) return;
              const drop = planFor(column.key, e.currentTarget, e.clientY);
              if (!drop?.allowed) {
                e.dataTransfer.dropEffect = 'none';
                if (over?.column === column.key) setOver(null);
                return;
              }
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over?.column !== column.key || over.drop.index !== drop.index) {
                setOver({ column: column.key, drop });
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setOver((current) => (current?.column === column.key ? null : current));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain');
              const drop = planFor(column.key, e.currentTarget, e.clientY);
              const task = tasks.find((item) => item.id === id);
              endDrag();
              if (!task || !drop?.allowed) return;
              const statusChanges = normalizeStatus(task.status) !== column.status;
              if (onDropTask) onDropTask(id, column.status, drop.rank);
              else if (statusChanges) onChangeStatus(id, column.status);
            }}
            style={{
              ...styles.column,
              backgroundColor: overHere ? colors.brandSoft : 'rgba(247, 240, 225, 0.65)',
              borderColor: overHere ? colors.brand : colors.hairlineSoft,
            }}
          >
            <ColumnHead
              label={column.label}
              count={list.length}
              staleCount={column.key === 'in_progress' ? staleInProgress : undefined}
              onAdd={column.key === 'todo' ? onAdd : undefined}
            />
            <div style={styles.body}>
              {list.map((task, index) => {
                const canWrite = canWriteTask(task.space_id);
                const isSource = task.id === draggingId;
                const lineHere = overHere && overHere.index >= 0 && !isSource && overHere.index === restIndex;
                if (!isSource) restIndex += 1;
                return (
                  <Fragment key={task.id}>
                    {showDivider && index === pressing ? (
                      <div style={styles.divider}>
                        <span style={styles.dividerLine} />
                        <span style={styles.dividerText}>Your order</span>
                        <span style={styles.dividerLine} />
                      </div>
                    ) : null}
                    {lineHere ? <div style={styles.dropLine} /> : null}
                    <div
                      data-card-id={task.id}
                      draggable={canWrite}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingId(task.id);
                      }}
                      onDragEnd={endDrag}
                      style={{
                        cursor: canWrite ? 'grab' : 'default',
                        opacity: isSource ? 0.4 : 1,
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
                        media={mediaByTask?.[task.id]}
                        onPress={() => onOpen(task.id)}
                      />
                    </div>
                  </Fragment>
                );
              })}
              {overHere && overHere.index >= 0 && overHere.index >= rest.length && rest.length > 0 ? (
                <div style={styles.dropLine} />
              ) : null}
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
  dropLine: {
    height: 3,
    borderRadius: 2,
    background: colors.brand,
    margin: '-5.5px 2px',
    flexShrink: 0,
  },
  divider: { display: 'flex', alignItems: 'center', gap: 8, padding: '2px 4px' },
  dividerLine: { flex: 1, height: 1, background: colors.hairline },
  dividerText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
};
