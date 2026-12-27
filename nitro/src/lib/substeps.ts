/**
 * Sub-steps: the small checklist inside one action. Each step has a title,
 * a done state, an optional instruction and optional photos or videos.
 * Steps belong to their action only. A repeating action brings its steps
 * back unticked (the server copies them).
 *
 * Pure helpers, shared by the app and its tests.
 */

import { localToday } from './today';

export const SUBSTEP_TITLE_MAX = 500;
export const SUBSTEP_INSTRUCTION_MAX = 4000;

export type SubstepMediaType = 'image' | 'video';

export type SubstepMedia = {
  id: string;
  substep_id: string;
  path: string;
  media_type: SubstepMediaType;
  /** Signed URL for display, or null when it could not be signed. */
  url: string | null;
};

export type Substep = {
  id: string;
  task_id: string;
  title: string;
  instruction: string | null;
  done: boolean;
  position: number;
  done_at: string | null;
  done_by: string | null;
  created_at: string;
  media: SubstepMedia[];
};

export type SubstepCounts = {
  substep_count?: number | null;
  substep_done_count?: number | null;
  /** Title of the first incomplete sub-step, when the list loaded it. */
  next_substep_title?: string | null;
};

/** Fields needed to pick the next open step in display order. */
export type SubstepOrder = Pick<Substep, 'title' | 'done' | 'position' | 'created_at'>;

/** "2/5 steps", or null when the action has no sub-steps. */
export function substepProgressLabel(task: SubstepCounts): string | null {
  const total = Math.max(0, task.substep_count ?? 0);
  if (total === 0) return null;
  const done = Math.min(total, Math.max(0, task.substep_done_count ?? 0));
  return `${done}/${total} ${total === 1 ? 'step' : 'steps'}`;
}

/** True when every sub-step is ticked (and there is at least one). */
export function allSubstepsDone(task: SubstepCounts): boolean {
  const total = task.substep_count ?? 0;
  return total > 0 && (task.substep_done_count ?? 0) >= total;
}

/** How many steps the planner shows under an action. */
export const PLANNER_STEP_CAP = 5;

/** The planner day a timestamp falls on, after the day-end hour. */
function localDayOf(iso: string): string {
  return localToday(new Date(iso));
}

/**
 * What the planner shows under an action, at most PLANNER_STEP_CAP steps:
 * the open ones first, in step order, then steps ticked on `today` (a local
 * YYYY-MM-DD) below them, so a ticked step sinks. Open steps take the room
 * first. A step ticked a moment ago has no `done_at` yet and counts as today.
 */
export function plannerSubsteps<T extends Pick<Substep, 'done' | 'done_at' | 'position' | 'created_at'>>(
  steps: readonly T[],
  today: string,
): { shown: T[]; hiddenOpen: number; done: number; total: number; allDone: boolean } {
  const ordered = sortSubsteps(steps);
  const open = ordered.filter((step) => !step.done);
  const doneToday = ordered.filter((step) => step.done && (!step.done_at || localDayOf(step.done_at) === today));
  const shownOpen = open.slice(0, PLANNER_STEP_CAP);
  const shown = [...shownOpen, ...doneToday.slice(0, PLANNER_STEP_CAP - shownOpen.length)];
  return {
    shown,
    hiddenOpen: open.length - shownOpen.length,
    done: ordered.length - open.length,
    total: ordered.length,
    allDone: ordered.length > 0 && open.length === 0,
  };
}

/** Steps in display order: position, then creation time. */
export function sortSubsteps<T extends Pick<Substep, 'position' | 'created_at'>>(steps: readonly T[]): T[] {
  return [...steps].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
}

/**
 * Title of the first incomplete sub-step in the same order as the action
 * detail screen, or null when there are none or every step is done.
 */
export function getNextSubstepTitle(steps: readonly SubstepOrder[] | null | undefined): string | null {
  if (!steps?.length) return null;
  const next = sortSubsteps(steps).find((step) => !step.done);
  if (!next) return null;
  const title = next.title.trim();
  return title || null;
}

/** Count plus the next open step, for a card footer and its accessibility label. */
export function substepCardLabel(task: SubstepCounts): string | null {
  const label = substepProgressLabel(task);
  if (!label) return null;
  if (allSubstepsDone(task)) return label;
  const next = task.next_substep_title?.trim();
  return next ? `${label} · ${next}` : label;
}

/** Position for a step added at the end of the list. */
export function positionAtEnd(steps: readonly Pick<Substep, 'position'>[]): number {
  if (steps.length === 0) return 1;
  return Math.max(...steps.map((step) => step.position)) + 1;
}

/**
 * New position for the step at `index` after moving it one place up
 * (direction -1) or down (+1), or null when it is already at that edge.
 * Positions are floats, so only the moved step changes.
 */
export function positionAfterMove(
  steps: readonly Pick<Substep, 'position'>[],
  index: number,
  direction: -1 | 1,
): number | null {
  const target = index + direction;
  if (index < 0 || index >= steps.length || target < 0 || target >= steps.length) return null;
  const beyond = target + direction;
  const anchor = steps[target].position;
  if (beyond < 0 || beyond >= steps.length) {
    return direction === -1 ? anchor - 1 : anchor + 1;
  }
  const other = steps[beyond].position;
  const next = (anchor + other) / 2;
  // Two steps on the same position: step past the anchor instead.
  if (next === anchor || next === other) return direction === -1 ? anchor - 0.5 : anchor + 0.5;
  return next;
}

/** Trimmed title, or null when it is blank or too long to keep. */
export function cleanSubstepTitle(value: string): string | null {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  return trimmed.slice(0, SUBSTEP_TITLE_MAX);
}

/** Trimmed instruction, or null when it is blank. */
export function cleanSubstepInstruction(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, SUBSTEP_INSTRUCTION_MAX);
}

/** A step opens to show more when it has an instruction or media. */
export function hasSubstepDetail(step: Pick<Substep, 'instruction' | 'media'>): boolean {
  return Boolean(step.instruction?.trim()) || step.media.length > 0;
}

/** Storage path for a sub-step photo or video, inside the task-media bucket. */
export function substepMediaPath(spaceId: string, taskId: string, fileId: string, ext: string): string {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 4) || 'jpg';
  return `${spaceId}/${taskId}/substeps/${fileId}.${safeExt}`;
}

/** Replace one step in a cached list (optimistic updates). */
export function patchSubstepList<T extends { id: string }>(
  steps: readonly T[] | undefined,
  id: string,
  patch: Partial<T>,
): T[] | undefined {
  if (!steps) return steps;
  return steps.map((step) => (step.id === id ? { ...step, ...patch } : step));
}

/** The counters a card shows, recomputed from a list (optimistic updates). */
export function countsFromSteps(
  steps: readonly Pick<Substep, 'done'>[],
): Required<Pick<SubstepCounts, 'substep_count' | 'substep_done_count'>> {
  return {
    substep_count: steps.length,
    substep_done_count: steps.filter((step) => step.done).length,
  };
}
