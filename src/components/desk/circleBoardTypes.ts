import type { Attachment } from '@/data/attachments';
import type { TaskStatus, TaskWithRefs } from '@/lib/types';

export type CircleBoardProps = {
  tasks: TaskWithRefs[];
  agentIds: ReadonlySet<string>;
  selectedId: string | null;
  /** Photos per task id, so cards show their first photo. */
  mediaByTask?: Record<string, Attachment[]>;
  /** My Actions spans circles, so each card names its circle. */
  showSpaceTag?: boolean;
  canWriteTask: (spaceId: string) => boolean;
  onOpen: (id: string) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  /** Owners and admins can set the shared manual order (same rule as the phone list). */
  canReorderTask?: (spaceId: string) => boolean;
  /**
   * A web drop: the column it landed in and the new shared rank, or null to
   * keep the rank. Falls back to onChangeStatus when omitted.
   */
  onDropTask?: (id: string, status: TaskStatus, rank: string | null) => void;
  /** Adds an action to the Not started column. Omitted when the circle is read-only. */
  onAdd?: () => void;
  /** Opens every finished action, since the board only keeps this week's. */
  onOpenCompleted?: () => void;
};
