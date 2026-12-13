// Ported from src/hooks/useFocusSession.ts.
//
// Dropped for NitroUI: the local notification when a session ends with the app
// in the background, and the countdown in the window title. NitroUI has no
// notifications module yet. The session still ends on the server's clock, so a
// session that ran out while the app was closed is a filled circle, and the
// break banner shows, on the next open.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useCompleteFocus, useFocusState, useStartFocus, useStopFocus } from '@/data/focus';
import { track } from '@/lib/analytics';
import { confirmDialog } from '@/lib/dialog';
import {
  BREAK_BANNER_RECENT_MS,
  BREAK_MINUTES,
  canFocus,
  minutesElapsed,
  remainingMs,
  runningSession,
  sessionMinutes,
  sessionProgress,
  type FocusState,
} from '@/lib/focus';
import { hapticSuccess } from '@/lib/haptics';
import { todayLineTitle, type TodayLine } from '@/lib/today';
import { storage as AsyncStorage } from '@/platform/storage';
import { Toast } from '@/ui/toast';

const BANNER_KEY = 'planner.focus.lastBanner';

export type BreakState = { taskId: string; skip: number; shownAt: number } | null;

function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Something went wrong. Try again.';
}

/**
 * Everything the Planner needs for focus sessions on one day: counts per
 * action, the running session with a ticking clock, start and stop, the
 * end-of-session moment (chime, haptic, break banner). Only today can start a
 * session.
 */
export function useFocusSession(input: {
  day: string;
  isToday: boolean;
  enabled: boolean;
  lines: readonly TodayLine[];
  onChime: () => void;
}) {
  const { day, isToday, enabled, lines, onChime } = input;
  const taskIds = useMemo(
    () => lines.filter((line) => canFocus(line)).map((line) => line.taskId as string),
    [lines],
  );
  const query = useFocusState(day, taskIds, enabled);
  const states = useMemo(() => query.data ?? [], [query.data]);
  const byTask = useMemo(() => new Map(states.map((state) => [state.taskId, state])), [states]);
  const running = runningSession(states);
  const start = useStartFocus();
  const stopMutation = useStopFocus();
  const complete = useCompleteFocus();
  const [now, setNow] = useState(() => Date.now());
  const [breakState, setBreakState] = useState<BreakState>(null);
  const completing = useRef<string | null>(null);

  // A one-second clock while something runs. Time comes from ends_at.
  useEffect(() => {
    if (!running) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [running?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = running ? remainingMs(running.endsAt, now) : 0;
  const progress = running ? sessionProgress(running.startedAt, running.endsAt, now) : 0;

  // The session reached 0:00 while the app is open.
  useEffect(() => {
    if (!running || left > 0 || completing.current === running.id) return;
    completing.current = running.id;
    const session = running;
    const state = byTask.get(session.taskId);
    complete.mutate(session.id, {
      onSuccess: () => {
        onChime();
        hapticSuccess();
        setBreakState({ taskId: session.taskId, skip: 0, shownAt: Date.now() });
        void AsyncStorage.setItem(BANNER_KEY, session.id).catch(() => undefined);
        const line = lines.find((item) => item.taskId === session.taskId);
        track('focus_session_completed', {
          is_pick: Boolean(line?.focused),
          total_sessions_on_task: (state?.totalCount ?? 0) + 1,
          completed_in_background: false,
        });
      },
      onError: () => {
        completing.current = null;
      },
    });
  }, [running, left]); // eslint-disable-line react-hooks/exhaustive-deps

  // A session that ended while the app was closed: show the break once.
  useEffect(() => {
    if (!isToday || running || states.length === 0) return;
    let latest: FocusState | null = null;
    for (const state of states) {
      if (!state.lastCompletedAt) continue;
      if (!latest || (latest.lastCompletedAt ?? '') < state.lastCompletedAt) latest = state;
    }
    if (!latest?.lastCompletedAt) return;
    const ended = Date.parse(latest.lastCompletedAt);
    if (!Number.isFinite(ended) || Date.now() - ended > BREAK_BANNER_RECENT_MS) return;
    const marker = `${latest.taskId}:${latest.lastCompletedAt}`;
    const found = latest;
    void AsyncStorage.getItem(BANNER_KEY)
      .then((seen) => {
        if (seen === marker || completing.current) return;
        void AsyncStorage.setItem(BANNER_KEY, marker);
        setBreakState({ taskId: found.taskId, skip: 0, shownAt: ended });
        const line = lines.find((item) => item.taskId === found.taskId);
        track('focus_session_completed', {
          is_pick: Boolean(line?.focused),
          total_sessions_on_task: found.totalCount,
          completed_in_background: true,
        });
      })
      .catch(() => undefined);
  }, [isToday, running, states]); // eslint-disable-line react-hooks/exhaustive-deps

  // The break banner hides itself after five minutes.
  useEffect(() => {
    if (!breakState) return;
    const wait = Math.max(0, breakState.shownAt + BREAK_MINUTES * 60 * 1000 - Date.now());
    const timer = setTimeout(() => setBreakState(null), wait);
    return () => clearTimeout(timer);
  }, [breakState]);

  const doStart = useCallback(
    async (line: TodayLine) => {
      if (!line.taskId) return;
      const state = byTask.get(line.taskId);
      setBreakState(null);
      const session = await start.mutateAsync({ taskId: line.taskId, day, itemId: line.virtual ? null : line.id });
      track('focus_session_started', {
        is_pick: Boolean(line.focused),
        minutes: sessionMinutes(session.startedAt, session.endsAt),
        session_index_today: (state?.todayCount ?? 0) + 1,
      });
    },
    [byTask, day, start, setBreakState],
  );

  const startSession = useCallback(
    async (line: TodayLine) => {
      if (!isToday || !canFocus(line)) return;
      try {
        if (running) {
          if (running.taskId === line.taskId) return;
          const current = lines.find((item) => item.taskId === running.taskId);
          const ok = await confirmDialog({
            title: `Stop ${current ? todayLineTitle(current) : 'the running session'} and start ${todayLineTitle(line)}?`,
            message: 'The running session stops early and does not fill a circle.',
            confirmLabel: 'Stop and start',
            cancelLabel: 'Keep going',
          });
          if (!ok) return;
          await stopMutation.mutateAsync(running.id);
          track('focus_session_abandoned', { minutes_elapsed: minutesElapsed(running.startedAt, Date.now()) });
        }
        await doStart(line);
      } catch (error) {
        Toast.show({ type: 'error', text1: 'Couldn’t start a session', text2: messageOf(error) });
      }
    },
    [doStart, isToday, lines, running, stopMutation],
  );

  const stopSession = useCallback(async () => {
    if (!running) return;
    const session = running;
    const ok = await confirmDialog({
      title: 'Stop session?',
      message: `A circle only fills after ${sessionMinutes(session.startedAt, session.endsAt)} minutes.`,
      confirmLabel: 'Stop',
      cancelLabel: 'Keep going',
      destructive: true,
    });
    if (!ok) return;
    try {
      await stopMutation.mutateAsync(session.id);
      track('focus_session_abandoned', { minutes_elapsed: minutesElapsed(session.startedAt, Date.now()) });
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Couldn’t stop the session', text2: messageOf(error) });
    }
  }, [running, stopMutation]);

  /** "Finished" on an action whose session is still running abandons it, keeping counts honest. */
  const abandonFor = useCallback(
    async (taskId: string) => {
      if (!running || running.taskId !== taskId) return;
      if (remainingMs(running.endsAt, Date.now()) <= 0) return;
      try {
        await stopMutation.mutateAsync(running.id);
        track('focus_session_abandoned', { minutes_elapsed: minutesElapsed(running.startedAt, Date.now()) });
      } catch {
        // The tick still lands; the session completes or lapses on its own.
      }
    },
    [running, stopMutation],
  );

  const focusStartedToday = useMemo(
    () => states.some((state) => state.todayCount > 0 || (state.runningId !== null && isToday)),
    [states, isToday],
  );

  return {
    byTask,
    running,
    remaining: left,
    progress,
    breakState,
    setBreakState,
    startSession,
    stopSession,
    abandonFor,
    focusStartedToday,
    refetch: query.refetch,
  };
}
