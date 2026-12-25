import type { Database } from './database.types';
import type { TaskHandoff } from './handoff';

export type { TaskHandoff };

type Tables = Database['public']['Tables'];

export type Profile = Tables['profiles']['Row'];
export type Space = Tables['spaces']['Row'];
export type SpaceMember = Tables['space_members']['Row'];
export type Task = Tables['tasks']['Row'];
export type Label = Tables['labels']['Row'];
export type Invite = Tables['invites']['Row'];
export type Project = Tables['projects']['Row'];
export type NoteRow = Tables['notes']['Row'];

export type TaskStatus = 'todo' | 'in_progress' | 'done';
/** Phone and other narrow lists. In progress stays inside To do. */
export type ListStatus = 'todo' | 'done';
export type SpaceRole = 'owner' | 'admin' | 'member' | 'viewer';
export type Priority = 'low' | 'medium' | 'high';

export const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'To do' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'done', label: 'Done' },
];

export const LIST_STATUSES: { key: ListStatus; label: string }[] = [
  { key: 'todo', label: 'To do' },
  { key: 'done', label: 'Done' },
];

/** A space the current user belongs to, with their role and open-task count. */
export type SpaceWithMeta = Space & {
  role: SpaceRole;
  openCount: number;
};

export type TaskAssignee = Pick<Profile, 'id' | 'display_name' | 'avatar_url'>;

/** A task joined with its space (name + color), assignees, and the latest handoff. */
export type TaskWithRefs = Task & {
  space: Pick<Space, 'id' | 'name' | 'color'> | null;
  project: Pick<Project, 'id' | 'name'> | null;
  assignees: TaskAssignee[];
  latest_handoff: TaskHandoff | null;
  agent_log_count: number;
  /** First incomplete sub-step title in display order, or null. */
  next_substep_title?: string | null;
};

/** A roster entry: membership joined with the member's profile. */
export type RosterMember = SpaceMember & {
  profile: Pick<Profile, 'id' | 'display_name' | 'avatar_url'> | null;
};

export const ROLE_LABELS: Record<SpaceRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
};

export function canWrite(role: SpaceRole | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'member';
}

export function canManage(role: SpaceRole | undefined): boolean {
  return role === 'owner' || role === 'admin';
}
