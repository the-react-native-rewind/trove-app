import type { TaskStatus, TaskWithRefs } from '@/lib/types';

export type CircleBoardProps = {
  tasks: TaskWithRefs[];
  agentIds: ReadonlySet<string>;
  selectedId: string | null;
  /** My Actions spans circles, so each card names its circle. */
  showSpaceTag?: boolean;
  canWriteTask: (spaceId: string) => boolean;
  onOpen: (id: string) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  /** Adds an action to the Not started column. Omitted when the circle is read-only. */
  onAdd?: () => void;
  /** Opens every finished action, since the board only keeps this week's. */
  onOpenCompleted?: () => void;
};
