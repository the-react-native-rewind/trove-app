import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { runningSession, type FocusState } from '@/lib/focus';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

/**
 * Focus sessions live on the server. The client reads counts and the running
 * session with list_focus_state, which also completes an expired session, so a
 * session that ended while the app was closed is a filled circle on next open.
 */

type FocusStateRow = {
  task_id: string;
  today_count: number;
  total_count: number;
  running_id: string | null;
  running_started_at: string | null;
  running_ends_at: string | null;
  last_completed_at: string | null;
};

function mapState(row: FocusStateRow): FocusState {
  return {
    taskId: row.task_id,
    todayCount: row.today_count,
    totalCount: row.total_count,
    runningId: row.running_id,
    runningStartedAt: row.running_started_at,
    runningEndsAt: row.running_ends_at,
    lastCompletedAt: row.last_completed_at,
  };
}

export function focusKey(userId: string) {
  return ['focus', userId] as const;
}

/**
 * Counts for the actions on a day, plus whatever is running. Refetches every
 * minute only while a session runs, so a second device catches up.
 */
export function useFocusState(day: string, taskIds: readonly string[], enabled = true) {
  const { userId } = useAuth();
  const ids = [...new Set(taskIds)].sort();
  return useQuery({
    queryKey: [...focusKey(userId ?? ''), day, ids.join(',')],
    enabled: !!userId && !!day && enabled,
    refetchOnWindowFocus: true,
    placeholderData: (previous) => previous,
    refetchInterval: (query) => {
      const data = query.state.data as FocusState[] | undefined;
      return data && runningSession(data) ? 60_000 : false;
    },
    queryFn: async (): Promise<FocusState[]> => {
      const { data, error } = await supabase.rpc('list_focus_state', {
        p_day: day,
        p_task_ids: ids,
      });
      if (error) throw error;
      return ((data ?? []) as FocusStateRow[]).map(mapState);
    },
  });
}

export type StartedSession = {
  id: string;
  taskId: string;
  startedAt: string;
  endsAt: string;
};

export function useStartFocus() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { taskId: string; day: string; itemId: string | null }): Promise<StartedSession> => {
      const { data, error } = await supabase.rpc('start_focus_session', {
        p_task_id: input.taskId,
        p_day: input.day,
        p_today_item_id: input.itemId,
      });
      if (error) throw error;
      const row = data as unknown as { id: string; task_id: string; started_at: string; ends_at: string };
      return { id: row.id, taskId: row.task_id, startedAt: row.started_at, endsAt: row.ends_at };
    },
    onSettled: () => {
      if (userId) void qc.invalidateQueries({ queryKey: focusKey(userId) });
    },
  });
}

export function useStopFocus() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('stop_focus_session', { p_id: id });
      if (error) throw error;
    },
    onSettled: () => {
      if (userId) void qc.invalidateQueries({ queryKey: focusKey(userId) });
    },
  });
}

export function useCompleteFocus() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('complete_focus_session', { p_id: id });
      if (error) throw error;
    },
    onSettled: () => {
      if (userId) void qc.invalidateQueries({ queryKey: focusKey(userId) });
    },
  });
}
