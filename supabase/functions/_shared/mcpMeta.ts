import type { McpToolName } from './mcpTools.ts';

/**
 * Human titles and behaviour hints for every MCP tool.
 * Directories (Claude, ChatGPT, the official registry) read these.
 * destructiveHint is true when the call can remove data the person had.
 * Completing a task is reversible, so it is not destructive.
 * openWorldHint is true when the call reaches outside Trove (an email, or a
 * download from a URL the caller supplies).
 */
export type ToolMetadata = {
  title: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
};

export const SERVER_VERSION = '1.10.0';

export const toolMetadata: Record<McpToolName, ToolMetadata> = {
  list_circles: {
    title: 'List circles',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  get_circle: {
    title: 'Get a circle',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  create_circle: {
    title: 'Create a circle',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  list_my_tasks: {
    title: 'List my tasks',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_circle_tasks: {
    title: 'List circle tasks',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  create_task: {
    title: 'Create a task',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  create_tasks_bulk: {
    title: 'Create tasks in bulk',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  update_task: {
    title: 'Update a task',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  complete_task: {
    title: 'Complete a task',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  assign_task: {
    title: 'Assign a task',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  handoff_task: {
    title: 'Hand off a task',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  add_agent_log_entry: {
    title: 'Add an agent log entry',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  list_agent_log: {
    title: 'List the agent log',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  get_task: {
    title: 'Get a task',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_substeps: {
    title: 'List sub-steps',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  check_substep: {
    title: 'Tick a sub-step',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  move_task: {
    title: 'Move a task',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  add_task_attachment: {
    title: 'Attach a file',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  },
  list_members: {
    title: 'List members',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  invite_to_circle: {
    title: 'Invite to a circle',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  },
  list_today: {
    title: 'List today',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  add_today_item: {
    title: 'Add a Today line',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  dismiss_today_item: {
    title: 'Take a line off today',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  restore_today_item: {
    title: 'Put a Today line back',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  move_today_item_to_day: {
    title: 'Move a Today line',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_open_past_today: {
    title: 'List open lines from earlier days',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  check_today_item: {
    title: 'Mark a Today line done',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_projects: {
    title: 'List projects',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  create_project: {
    title: 'Create a project',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  update_project: {
    title: 'Update a project',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  set_member_projects: {
    title: 'Set a member’s projects',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_today_suggestions: {
    title: 'List Today suggestions',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  dismiss_today_suggestion: {
    title: 'Dismiss a Today suggestion',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  convert_today_item_to_task: {
    title: 'Make a Today line an action',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  set_today_picks: {
    title: 'Set focus picks',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  add_routine: {
    title: 'Add a routine',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  list_routines: {
    title: 'List routines',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_focus_sessions: {
    title: 'List focus sessions',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  add_inbox_item: {
    title: 'Add to the inbox',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },  list_goals: {
    title: 'List a circle’s goals',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  create_goal: {
    title: 'Set a goal',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  update_goal: {
    title: 'Update a goal',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  list_notes: {
    title: 'List a circle’s notes',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  get_note: {
    title: 'Get a note',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  create_note: {
    title: 'Create a note',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  update_note: {
    title: 'Update a note',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  pin_note: {
    title: 'Pin or unpin a note',
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  delete_note: {
    title: 'Delete a note',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
};

export type McpIcon = {
  src: string;
  mimeType: 'image/png';
  sizes: string[];
};

export type McpImplementation = {
  name: 'trove';
  title: 'Trove';
  version: string;
  description: string;
  websiteUrl: string;
  icons: McpIcon[];
};

/** Server card advertised on initialize. Icons live on the public website. */
export function mcpImplementation(siteUrl: string, version: string = SERVER_VERSION): McpImplementation {
  const site = siteUrl.replace(/\/$/, '');
  return {
    name: 'trove',
    title: 'Trove',
    version,
    description: 'Shared lists for the circles you belong to.',
    websiteUrl: site,
    icons: [
      { src: `${site}/apple-touch-icon.png`, mimeType: 'image/png', sizes: ['180x180'] },
      { src: `${site}/mark.png`, mimeType: 'image/png', sizes: ['160x160'] },
    ],
  };
}
