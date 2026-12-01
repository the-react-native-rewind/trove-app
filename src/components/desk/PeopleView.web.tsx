import { type CSSProperties, Fragment, useMemo, useState } from 'react';

import { normalizeStatus } from '@/lib/board';
import { importancePlaces, peopleLoad, planPeopleDrop, type PeopleDrop, pressingCount } from '@/lib/desk';
import { colors, radii } from '@/theme/tokens';
import { Text } from '../ui/Text';
import { DeskCard } from './DeskCard';
import { deskDragStyles, slotAt } from './deskDrag.web';
import {
  PersonColumnHeader,
  type PeopleViewProps,
  peopleColumnId,
  peopleColumnKey,
} from './PeopleViewParts';

type Over = { key: string; drop: PeopleDrop };

/**
 * Who's on what, on the web: drag a card up or down a person to set the
 * shared order the board and phone list use, or drop it on someone else to
 * reassign it. Overdue and soon-due cards stay above "Your order".
 */
export function PeopleView({
  tasks,
  members,
  selectedId,
  mediaByTask,
  canWriteTask,
  canReorderTask = () => false,
  onOpen,
  onDropPerson,
}: PeopleViewProps) {
  const data = useMemo(() => {
    const now = new Date();
    return { now, rows: peopleLoad(tasks, members, now), ...importancePlaces(tasks) };
  }, [tasks, members]);
  const now = data.now;
  const agentIds = useMemo(
    () => new Set(members.filter((m) => m.isAgent).map((m) => m.userId)),
    [members],
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [fromId, setFromId] = useState<string | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const dragged = draggingId ? (tasks.find((task) => task.id === draggingId) ?? null) : null;

  function planFor(rowKey: string, columnEl: HTMLElement, clientY: number): PeopleDrop | null {
    if (!dragged || draggingId === null) return null;
    const row = data.rows.find((item) => peopleColumnKey(item) === rowKey);
    if (!row) return null;
    return planPeopleDrop({
      queue: row.queue,
      dragged,
      rawIndex: slotAt(columnEl, clientY, draggingId),
      fromId,
      toId: peopleColumnId(row),
      canWrite: canWriteTask(dragged.space_id),
      canReorder: canReorderTask(dragged.space_id),
      peers: tasks,
      now,
    });
  }

  function endDrag() {
    setDraggingId(null);
    setFromId(null);
    setOver(null);
  }

  return (
    <div style={styles.board}>
      {data.rows.map((row) => {
        const key = peopleColumnKey(row);
        const overHere = over?.key === key && draggingId !== null ? over.drop : null;
        const rest = row.queue.filter((task) => task.id !== draggingId);
        const inProgress = row.queue.filter((task) => normalizeStatus(task.status) === 'in_progress');
        const todos = row.queue.filter((task) => normalizeStatus(task.status) === 'todo');
        const ipPressing = pressingCount(inProgress, now);
        const todoPressing = pressingCount(todos, now);
        const showIpDivider = ipPressing > 0 && ipPressing < inProgress.length;
        const showTodoDivider = todoPressing > 0 && todoPressing < todos.length;
        let restIndex = 0;
        return (
          <div
            key={key}
            onDragOver={(e) => {
              if (!draggingId) return;
              const drop = planFor(key, e.currentTarget, e.clientY);
              if (!drop?.allowed) {
                e.dataTransfer.dropEffect = 'none';
                if (over?.key === key) setOver(null);
                return;
              }
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over?.key !== key || over.drop.index !== drop.index) {
                setOver({ key, drop });
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setOver((current) => (current?.key === key ? null : current));
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/plain');
              const drop = planFor(key, e.currentTarget, e.clientY);
              endDrag();
              if (!drop?.allowed) return;
              onDropPerson?.(id, drop.assigneeIds, drop.rank);
            }}
            style={{
              ...styles.column,
              backgroundColor: overHere ? colors.brandSoft : 'rgba(247, 240, 225, 0.65)',
              borderColor: overHere ? colors.brand : colors.hairlineSoft,
            }}
          >
            <PersonColumnHeader row={row} />
            <div style={styles.body}>
              {row.queue.map((task, index) => {
                const canWrite = canWriteTask(task.space_id);
                const isSource = task.id === draggingId;
                const lineHere = overHere && overHere.index >= 0 && !isSource && overHere.index === restIndex;
                if (!isSource) restIndex += 1;
                const showIp = showIpDivider && index === ipPressing;
                const showTodo =
                  showTodoDivider && index === inProgress.length + todoPressing;
                return (
                  <Fragment key={`${peopleColumnKey(row)}-${task.id}`}>
                    {showIp || showTodo ? (
                      <div style={deskDragStyles.divider}>
                        <span style={deskDragStyles.dividerLine} />
                        <span style={deskDragStyles.dividerText}>Your order</span>
                        <span style={deskDragStyles.dividerLine} />
                      </div>
                    ) : null}
                    {lineHere ? <div style={deskDragStyles.dropLine} /> : null}
                    <div
                      data-card-id={task.id}
                      draggable={canWrite}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingId(task.id);
                        setFromId(peopleColumnId(row));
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
                          data.places[task.id] === undefined
                            ? undefined
                            : { place: data.places[task.id], total: data.total }
                        }
                        agentIds={agentIds}
                        selected={task.id === selectedId}
                        showProgressTag
                        canWrite={canWrite}
                        media={mediaByTask?.[task.id]}
                        onPress={() => onOpen(task.id)}
                      />
                    </div>
                  </Fragment>
                );
              })}
              {overHere && overHere.index >= 0 && overHere.index >= rest.length && rest.length > 0 ? (
                <div style={deskDragStyles.dropLine} />
              ) : null}
              {row.queue.length === 0 ? (
                <Text variant="meta" color={colors.inkFaint} style={{ paddingVertical: 8, paddingHorizontal: 4 }}>
                  Nothing open
                </Text>
              ) : null}
            </div>
          </div>
        );
      })}
      {data.rows.length === 0 ? (
        <Text variant="body" color={colors.inkFaint}>
          No one is in this circle yet.
        </Text>
      ) : null}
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
    width: 300,
    flex: '0 0 300px',
    borderRadius: radii.lg,
    border: '1px solid',
    padding: '12px 10px 10px',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    boxSizing: 'border-box',
    transition: 'background-color 120ms ease, border-color 120ms ease',
    gap: 12,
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
