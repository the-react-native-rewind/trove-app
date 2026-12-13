import { useMemo } from 'react';

import { boardColumns, importancePlaces, isStale } from '@/lib/desk';
import type { TaskWithRefs } from '@/lib/types';

/** Columns, importance places and stale counts, recomputed only when tasks change. */
export function useBoardData(tasks: TaskWithRefs[]) {
  return useMemo(() => {
    const now = new Date();
    const columns = boardColumns(tasks, now);
    const { places, total } = importancePlaces(tasks);
    const staleInProgress = columns.in_progress.filter((task) => isStale(task, now)).length;
    return { now, columns, places, total, staleInProgress };
  }, [tasks]);
}
