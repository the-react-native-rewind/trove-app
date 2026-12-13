import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { track } from '@/lib/analytics';
import {
  daysToBitmask,
  onboardingPlanDay,
  type DayPlan,
  type OnboardingRoutine,
} from '@/lib/onboarding';
import { qk } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { EVERY_DAY, WEEKDAYS, localToday, type PlannerSection } from '@/lib/today';
import type { Profile } from '@/lib/types';
import { resolveAccent } from '@/theme/tokens';
import { useAuth } from '@/providers/AuthProvider';
import { useSpaces } from './spaces';
import { useCreateTask } from './tasks';
import { useAddTodayTask } from './today';

export type ApplyOnboardingResult = {
  created: number;
  failed: number;
  planDay: string;
  isTomorrow: boolean;
};

function daysLabel(mask: number): 'every' | 'weekdays' | 'custom' {
  if (mask === EVERY_DAY) return 'every';
  if (mask === WEEKDAYS) return 'weekdays';
  return 'custom';
}

/**
 * Write the built day: the evening start, morning and evening routines in list
 * order, the needle actions in Personal on the plan day, and those actions as
 * the day's focus picks. Each step is best-effort — one failure never stops the rest — and
 * `profiles.onboarded_at` is stamped at the end so the gate lets them through.
 * No circles are made here; Personal holds everything to start with.
 */
export function useApplyOnboarding() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  // Read once, so the hooks below keep the same day for the whole visit.
  const [{ day: planDay, isTomorrow }] = useState(() => onboardingPlanDay());
  const { data: spaces = [] } = useSpaces();
  const createTask = useCreateTask();
  const addPlannedTask = useAddTodayTask(planDay);

  return useMutation({
    mutationFn: async (plan: DayPlan): Promise<ApplyOnboardingResult> => {
      let created = 0;
      let failed = 0;
      const today = localToday();

      if (userId) {
        const { error } = await supabase
          .from('profiles')
          .update({ evening_starts_at: plan.eveningStartsAt })
          .eq('id', userId);
        if (error) failed += 1;
      }

      async function addRoutine(routine: OnboardingRoutine, section: PlannerSection) {
        const days = daysToBitmask(routine.days);
        try {
          const { error } = await supabase.rpc('add_today_routine', {
            p_text: routine.text,
            p_section: section,
            p_days: days,
            p_day: planDay,
            p_as_of: today,
          });
          if (error) throw error;
          created += 1;
          track('routine_created', { section, source: 'onboarding', days: daysLabel(days) });
        } catch {
          failed += 1;
        }
      }

      for (const routine of plan.morning) await addRoutine(routine, 'morning');
      for (const routine of plan.evening) await addRoutine(routine, 'evening');

      const personal = spaces.find((space) => space.is_default) ?? spaces[0];
      const picks: string[] = [];
      if (personal) {
        for (const title of plan.needle) {
          try {
            const task = await createTask.mutateAsync({
              space_id: personal.id,
              title,
              status: 'todo',
              priority: null,
              due_date: null,
            });
            created += 1;
            const itemId = await addPlannedTask.mutateAsync({
              taskId: task.id,
              title: task.title,
              spaceName: personal.name,
              spaceColor: resolveAccent(personal.color),
            });
            if (itemId) picks.push(itemId);
          } catch {
            failed += 1;
          }
        }
      } else {
        failed += plan.needle.length;
      }

      if (picks.length > 0) {
        const { error } = await supabase.rpc('set_focus_picks', { p_day: planDay, p_item_ids: picks });
        if (error) failed += 1;
      }

      await markOnboarded(userId, qc);
      return { created, failed, planDay, isTomorrow };
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.spaces });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      if (userId) {
        qc.invalidateQueries({ queryKey: ['today', userId] });
        qc.invalidateQueries({ queryKey: ['today-day-state', userId] });
        qc.invalidateQueries({ queryKey: ['today-routines', userId] });
        qc.invalidateQueries({ queryKey: qk.profile(userId) });
      }
    },
  });
}

/**
 * Stamp onboarded_at so the gate lets this person through, and update the cached
 * profile straight away so the redirect to Today doesn't bounce back to onboarding
 * before the refetch lands.
 */
async function markOnboarded(userId: string | null, qc: QueryClient) {
  if (!userId) return;
  const stamp = new Date().toISOString();
  await supabase.from('profiles').update({ onboarded_at: stamp }).eq('id', userId);
  qc.setQueryData<Profile | null>(qk.profile(userId), (prev) =>
    prev ? { ...prev, onboarded_at: stamp } : prev,
  );
}

/** Skip onboarding without creating anything (still marks them onboarded). */
export function useSkipOnboarding() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await markOnboarded(userId, qc);
    },
    onSettled: () => {
      if (userId) qc.invalidateQueries({ queryKey: qk.profile(userId) });
    },
  });
}
