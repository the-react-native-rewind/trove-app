import { importanceInsertionIndex } from './rank';

/** Left end of the slider. A new action stays at the bottom until someone moves it. */
export const DEFAULT_IMPORTANCE = 0;

export type PlacementTask = {
  status: string;
  project_id?: string | null;
  rank: string | null;
};

/** An open action the new one is placed among, as the slider names it. */
export type PlacementPeer = {
  rank: string;
  title: string;
};

function placementTasks<T extends PlacementTask>(tasks: readonly T[], projectId: string | null): T[] {
  return tasks
    .filter((task) => task.status !== 'done')
    .filter((task) => !projectId || task.project_id === projectId);
}

/**
 * Ranks the new action is placed among: open work in this list.
 * A project list only counts that project's open actions. Done work stays
 * out, because it is not in the list the slider is aiming at.
 */
export function ranksForPlacement(tasks: readonly PlacementTask[], projectId: string | null): string[] {
  return placementTasks(tasks, projectId).map((task) => task.rank ?? '');
}

/** The same actions as `ranksForPlacement`, with their titles. */
export function peersForPlacement(
  tasks: readonly (PlacementTask & { title: string })[],
  projectId: string | null,
): PlacementPeer[] {
  return placementTasks(tasks, projectId).map((task) => ({ rank: task.rank ?? '', title: task.title }));
}

export type ImportancePlace = {
  /** 1 is the top of the list. */
  position: number;
  /** How long the list is with the new action in it. */
  length: number;
  /** The action just above it, which it is not as important as. Null at the top. */
  above: string | null;
  /** The action just below it, which it is more important than. Null at the bottom. */
  below: string | null;
};

/**
 * Where `importance` lands the new action, and its neighbours there.
 * Uses the same slots as `rankForImportance`: ranks that tie share one.
 */
export function importancePlace(importance: number, peers: readonly PlacementPeer[]): ImportancePlace {
  const byRank = new Map<string, string>();
  for (const peer of peers) {
    if (peer.rank && !byRank.has(peer.rank)) byRank.set(peer.rank, peer.title);
  }
  const display = [...byRank.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const insertAt = importanceInsertionIndex(importance, display.length);
  return {
    position: insertAt + 1,
    length: display.length + 1,
    above: insertAt > 0 ? (byRank.get(display[insertAt - 1]) ?? null) : null,
    below: insertAt < display.length ? (byRank.get(display[insertAt]) ?? null) : null,
  };
}
