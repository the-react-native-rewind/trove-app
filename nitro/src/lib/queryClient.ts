import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/** Centralised query keys so invalidation stays consistent. */
export const qk = {
  session: ['session'] as const,
  profile: (userId: string) => ['profile', userId] as const,
  apiTokens: (userId: string) => ['api-tokens', userId] as const,
  oauthGrants: (userId: string) => ['oauth-grants', userId] as const,
  spaces: ['spaces'] as const,
  space: (spaceId: string) => ['space', spaceId] as const,
  roster: (spaceId: string) => ['roster', spaceId] as const,
  invites: (spaceId: string) => ['invites', spaceId] as const,
  projects: (spaceId: string) => ['projects', spaceId] as const,
  projectMembers: (spaceId: string) => ['project-members', spaceId] as const,
  notes: (spaceId: string) => ['notes', spaceId] as const,
  note: (noteId: string) => ['note', noteId] as const,
  // spaceId 'all' => Mine, tasks assigned to the current user across groups
  tasks: (spaceId: string) => ['tasks', spaceId] as const,
  task: (taskId: string) => ['task', taskId] as const,
  handoffs: (taskId: string) => ['handoffs', taskId] as const,
  agentLog: (taskId: string) => ['agent-log', taskId] as const,
  inbox: (userId: string) => ['inbox', userId] as const,
  goals: (userId: string) => ['goals', userId] as const,
  today: (userId: string, day: string) => ['today', userId, day] as const,
  yesterday: (userId: string, day: string) => ['yesterday', userId, day] as const,
  tomorrow: (userId: string, day: string) => ['tomorrow', userId, day] as const,
  todayReview: (userId: string, day: string) => ['today-review', userId, day] as const,
  todaySuggestions: (userId: string, day: string) => ['today-suggestions', userId, day] as const,
  todayTaskLinks: (userId: string, day: string) => ['today-task-links', userId, day] as const,
  // Under the links key, so anything that refreshes the links refreshes this too.
  todayTaskSchedule: (userId: string, day: string) =>
    ['today-task-links', userId, day, 'later'] as const,
  todayTaskChoices: (search: string) => ['today-task-choices', search] as const,
  weekTasks: (userId: string, weekStart: string) => ['week-tasks', userId, weekStart] as const,
  taskWeekPlan: (userId: string, taskId: string) => ['task-week-plan', userId, taskId] as const,
};
