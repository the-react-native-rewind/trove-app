// Trove MCP server (Streamable HTTP, stateless).
//
// Callers send either a personal access token (trove_…) or a Supabase Auth
// OAuth access token. verify_jwt is false so the gateway lets the OAuth
// discovery request through. Deploy with:
//   supabase functions deploy mcp --no-verify-jwt
//
// Queries run as that person, so row level security still applies. Personal
// tokens are exchanged for a one-hour user JWT. OAuth tokens are already
// user JWTs and are used as-is after signature, issuer, audience, and
// client_id checks.

import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@2.2.0';
import { z } from 'npm:zod@4.6.5';

import { loadSupabaseJwks, verifySupabaseAccessJwt } from '../_shared/accessJwt.ts';
import { bearerTokenPresented, readMcpAuthorization } from '../_shared/apiToken.ts';
import { jsonRpcErrorBody, mcpTransportError, readJsonRpcId, rewriteInternalErrorBody } from '../_shared/jsonRpc.ts';
import { SERVER_VERSION, mcpImplementation, toolMetadata, type ToolMetadata } from '../_shared/mcpMeta.ts';
import { TROVE_SKILL } from '../_shared/troveSkill.ts';
import {
  authorizationServerIssuer,
  canonicalMcpResourceUrl,
  isProtectedResourceMetadataPath,
  protectedResourceMetadata,
  resourceMetadataUrl,
  wwwAuthenticate,
} from '../_shared/oauthResource.ts';
import { oauthSessionIsActive } from '../_shared/oauthSession.ts';
import { DEFAULT_SITE_URL } from '../_shared/site.ts';
import {
  addAgentLogEntry,
  addTaskAttachment,
  assignTask,
  completeTask,
  createCircle,
  createTask,
  createTasksBulk,
  getCircle,
  getTask,
  handoffTask,
  listAgentLog,
  listSubsteps,
  checkSubstep,
  inviteToCircle,
  listProjects,
  createProject,
  updateProject,
  setMemberProjects,
  listCircleTasks,
  listCircles,
  listMembers,
  addInboxItem,
  addTodayItem,
  checkTodayItem,
  convertTodayItemToTask,
  setTodayPicks,
  addRoutine,
  listRoutines,
  listFocusSessions,
  dismissTodayItem,
  dismissTodaySuggestion,
  listMyTasks,
  listOpenPastToday,
  listToday,
  listTodaySuggestions,
  moveTask,
  moveTodayItem,
  restoreTodayItem,
  TASK_STATUSES,
  toolDescriptions,
  type TaskMediaContentType,
  updateTask,
  listGoals,
  createGoal,
  updateGoal,
  listNotes,
  getNote,
  createNote,
  updateNote,
  pinNote,
  deleteNote,
  type ToolResult,
  type TroveStore,
} from '../_shared/mcpTools.ts';
import { authenticate, readEnv } from './auth.ts';
import { supabaseStore } from './store.ts';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'mcp-session-id, www-authenticate',
};

const UNAUTHORIZED_DESCRIPTION =
  'Send Authorization: Bearer with a Trove personal token (trove_...) or a Supabase OAuth access token. Create a personal token in the app under Account, Connect an AI assistant, or approve the connection at the OAuth consent page.';

export type McpCaller = {
  userId: string;
  accessToken: string;
  clientId: string;
  scopes: string[];
  expiresAt?: number;
};

export type McpDeps = {
  resourceUrl: string;
  authorizationServerUrl: string;
  siteUrl: string;
  documentationUrl: string;
  authenticatePersonal: (token: string) => Promise<McpCaller | null>;
  authenticateOauth: (token: string) => Promise<McpCaller | null>;
  openStore: (userId: string, accessToken: string) => Promise<TroveStore>;
};

const circleTarget = {
  circle_id: z.string().uuid().optional().describe('Circle id from list_circles.'),
  circle_name: z
    .string()
    .optional()
    .describe('Circle name. Case-insensitive. Must match one circle you belong to. "Mine" is not a circle.'),
  personal: z.boolean().optional().describe('Use your private personal circle.'),
};

const dueFields = {
  due_on: z.string().optional().describe('Only tasks due on this date (YYYY-MM-DD).'),
  due_before: z.string().optional().describe('Only tasks due on or before this date (YYYY-MM-DD).'),
  due_after: z.string().optional().describe('Only tasks due on or after this date (YYYY-MM-DD).'),
};

const statusField = z
  .enum(TASK_STATUSES)
  .optional()
  .describe('todo, in_progress, or done. A list filter is exact: todo does not include in_progress.');

const assigneeFields = {
  assignee: z
    .string()
    .nullable()
    .optional()
    .describe('One member id, display name, "me", or null. Replaces the whole set. Pass assignee or assignees, not both.'),
  assignees: z
    .array(z.string())
    .nullable()
    .optional()
    .describe('Member ids, display names, or "me". Replaces the whole set. An empty list unassigns. Pass assignee or assignees, not both.'),
};

const repeatFields = {
  repeat_unit: z
    .enum(['day', 'week', 'month', 'never'])
    .nullable()
    .optional()
    .describe('day, week, month, never, or null. never and null clear the rule. Omit it on update to leave the rule unchanged.'),
  repeat_interval: z
    .number()
    .int()
    .min(1)
    .max(99)
    .optional()
    .describe('How many days, weeks, or months between occurrences. 1 to 99. Defaults to 1.'),
  repeat_weekday: z
    .number()
    .int()
    .min(0)
    .max(6)
    .nullable()
    .optional()
    .describe('0 = Sunday through 6 = Saturday. Used when repeat_unit is week. Omit it and the due date, or today (UTC), is used.'),
};

const projectFilter = {
  project_id: z.string().uuid().optional().describe('Only tasks in this project.'),
};

const projectWrite = {
  project_id: z
    .string()
    .uuid()
    .nullable()
    .optional()
    .describe(
      'Project in this circle. On create, omit it to leave the task on the circle list. On update, null clears the project and omitting it leaves the project unchanged.',
    ),
};

const taskInput = z.object({
  title: z.string().describe('What needs doing.'),
  notes: z.string().nullable().optional().describe('Longer notes. Stored as the task description.'),
  ...circleTarget,
  ...assigneeFields,
  due_date: z.string().nullable().optional().describe('Due date as YYYY-MM-DD, or null.'),
  tags: z.array(z.string()).optional().describe('Label names in this circle. Created if they do not exist yet.'),
  status: statusField,
  priority: z
    .enum(['low', 'medium', 'high'])
    .nullable()
    .optional()
    .describe('Places rank in the circle\'s overall order: high above the top, medium in the middle, low or null at the bottom.'),
  external_id: z
    .string()
    .optional()
    .describe('Stable id from the source (a Notion page id or Trello card id). Repeating it will not create a duplicate.'),
  ...repeatFields,
  ...projectWrite,
});

const handler = createMcpHandler((ctx) => {
  const store = ctx.authInfo?.extra?.store;
  const siteUrl = ctx.authInfo?.extra?.siteUrl;
  if (!isStore(store)) throw new Error('Not authenticated');
  return buildServer(store, typeof siteUrl === 'string' ? siteUrl : DEFAULT_SITE_URL);
});

export async function handleMcpRequest(req: Request, deps?: McpDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  let resolved: McpDeps;
  try {
    resolved = deps ?? productionDeps();
  } catch (error) {
    console.error('mcp is not configured', error instanceof Error ? error.message : error);
    const failure = mcpTransportError(error);
    return withCors(jsonRpcError(await requestRpcId(req), failure.message, failure.reason));
  }
  return dispatchMcp(req, resolved);
}

async function dispatchMcp(req: Request, deps: McpDeps): Promise<Response> {

  const url = new URL(req.url);
  if (isProtectedResourceMetadataPath(url.pathname)) {
    if (req.method !== 'GET') {
      return withCors(new Response(null, { status: 405, headers: { allow: 'GET, OPTIONS' } }));
    }
    return withCors(metadataResponse(deps));
  }

  const rpcId = await requestRpcId(req);
  const authorization = req.headers.get('Authorization');
  const credential = readMcpAuthorization(authorization);
  if (!credential) return unauthorized(deps, bearerTokenPresented(authorization));

  try {
    const caller = credential.kind === 'personal'
      ? await deps.authenticatePersonal(credential.token)
      : await deps.authenticateOauth(credential.token);
    if (!caller) return unauthorized(deps, true);
    const store = await deps.openStore(caller.userId, caller.accessToken);
    const response = await handler.fetch(req, {
      authInfo: {
        token: credential.token.slice(0, 12),
        clientId: caller.clientId,
        scopes: caller.scopes,
        expiresAt: caller.expiresAt,
        extra: { store, siteUrl: deps.siteUrl },
      },
    });
    return withCors(await actionable(response, rpcId));
  } catch (error) {
    console.error('mcp request failed', error instanceof Error ? error.message : error);
    const failure = mcpTransportError(error);
    return withCors(jsonRpcError(rpcId, failure.message, failure.reason));
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleMcpRequest(req));
}

function buildServer(store: TroveStore, siteUrl: string): McpServer {
  // SDK 2.2.0 copies options.instructions onto the initialize result.
  const server = new McpServer(mcpImplementation(siteUrl, SERVER_VERSION), {
    instructions: TROVE_SKILL,
  });

  server.registerPrompt(
    'trove_skill',
    {
      title: 'How to work with Trove',
      description: 'The Trove skill: circles, handoffs, and the agent log.',
    },
    async () => ({
      messages: [{ role: 'user', content: { type: 'text', text: TROVE_SKILL } }],
    }),
  );

  server.registerResource(
    'trove_skill',
    'trove://skill',
    {
      title: 'How to work with Trove',
      description: 'The Trove skill: circles, handoffs, and the agent log.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: TROVE_SKILL }],
    }),
  );

  server.registerTool(
    'list_circles',
    described('list_circles'),
    async () => asTool(await listCircles(store)),
  );

  server.registerTool(
    'get_circle',
    {
      ...described('get_circle'),
      inputSchema: z.object(circleTarget),
    },
    async (args) => asTool(await getCircle(store, args)),
  );

  server.registerTool(
    'create_circle',
    {
      ...described('create_circle'),
      inputSchema: z.object({
        name: z.string().describe('Circle name, such as Home or Garden.'),
        color: z
          .string()
          .optional()
          .describe(
            'Accent colour: sage, brand, moss, teal, dusk, lilac, plum, rose, terracotta, clay, ochre, honey, or #rrggbb. Defaults to sage.',
          ),
      }),
    },
    async (args) => asTool(await createCircle(store, args)),
  );

  server.registerTool(
    'list_my_tasks',
    {
      ...described('list_my_tasks'),
      inputSchema: z.object({
        ...circleTarget,
        ...projectFilter,
        status: statusField,
        ...dueFields,
        limit: limitField,
      }),
    },
    async (args) => asTool(await listMyTasks(store, args)),
  );

  server.registerTool(
    'list_circle_tasks',
    {
      ...described('list_circle_tasks'),
      inputSchema: z.object({
        ...circleTarget,
        ...projectFilter,
        status: statusField,
        ...dueFields,
        limit: limitField,
      }),
    },
    async (args) => asTool(await listCircleTasks(store, args)),
  );

  server.registerTool(
    'create_task',
    { ...described('create_task'), inputSchema: taskInput },
    async (args) => asTool(await createTask(store, args)),
  );

  server.registerTool(
    'create_tasks_bulk',
    {
      ...described('create_tasks_bulk'),
      inputSchema: z.object({
        ...circleTarget,
        tasks: z.array(taskInput).min(1).max(100).describe('Up to 100 tasks. A circle on this call is the default.'),
      }),
    },
    async (args) => asTool(await createTasksBulk(store, args)),
  );

  server.registerTool(
    'update_task',
    {
      ...described('update_task'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        title: z.string().optional(),
        notes: z
          .string()
          .nullable()
          .optional()
          .describe("Don't write status updates into notes. Use add_agent_log_entry."),
        status: statusField,
        priority: z
          .enum(['low', 'medium', 'high'])
          .nullable()
          .optional()
          .describe('For an owner or admin, sets rank in the circle\'s overall order: high above the current top, medium in the middle, low or null at the bottom. A member can set this label but cannot change rank.'),
        due_date: z.string().nullable().optional(),
        ...assigneeFields,
        tags: z.array(z.string()).optional().describe('Replaces the task\'s tags. An empty array clears them.'),
        ...repeatFields,
        ...projectWrite,
      }),
    },
    async (args) => asTool(await updateTask(store, args)),
  );

  server.registerTool(
    'complete_task',
    {
      ...described('complete_task'),
      inputSchema: z.object({ task_id: z.string().uuid() }),
    },
    async (args) => asTool(await completeTask(store, args)),
  );

  server.registerTool(
    'assign_task',
    {
      ...described('assign_task'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        assignee: assigneeFields.assignee.describe('Member id, display name, "me", or null. Replaces the whole set.'),
        assignees: assigneeFields.assignees,
      }),
    },
    async (args) => asTool(await assignTask(store, args)),
  );

  server.registerTool(
    'handoff_task',
    {
      ...described('handoff_task'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        to: z.string().describe('Member id or display name. "me" is rejected; you already have the task.'),
        status: z
          .enum(['todo', 'in_progress'])
          .optional()
          .describe('todo or in_progress. Omit to keep the current status. A done task reopens to todo.'),
        note: z
          .string()
          .nullable()
          .optional()
          .describe('Optional note, up to 2000 characters. Blank becomes no note.'),
      }),
    },
    async (args) => asTool(await handoffTask(store, args)),
  );

  server.registerTool(
    'add_agent_log_entry',
    {
      ...described('add_agent_log_entry'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        body: z.string().describe('What changed. One or two sentences, up to 4000 characters.'),
      }),
    },
    async (args) => asTool(await addAgentLogEntry(store, args)),
  );

  server.registerTool(
    'list_agent_log',
    {
      ...described('list_agent_log'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('How many entries to return, newest first. Default 20, maximum 100.'),
      }),
    },
    async (args) => asTool(await listAgentLog(store, args)),
  );

  server.registerTool(
    'get_task',
    {
      ...described('get_task'),
      inputSchema: z.object({ task_id: z.string().uuid() }),
    },
    async (args) => asTool(await getTask(store, args)),
  );

  server.registerTool(
    'list_substeps',
    {
      ...described('list_substeps'),
      inputSchema: z.object({ task_id: z.string().uuid() }),
    },
    async (args) => asTool(await listSubsteps(store, args)),
  );

  server.registerTool(
    'check_substep',
    {
      ...described('check_substep'),
      inputSchema: z.object({
        substep_id: z.string().uuid(),
        done: z.boolean().optional().describe('true ticks the sub-step, false unticks it. Defaults to true.'),
      }),
    },
    async (args) => asTool(await checkSubstep(store, args)),
  );

  server.registerTool(
    'move_task',
    {
      ...described('move_task'),
      inputSchema: z.object({
        task_id: z.string().uuid(),
        ...circleTarget,
      }),
    },
    async (args) => asTool(await moveTask(store, args)),
  );

  server.registerTool(
    'add_task_attachment',
    {
      ...described('add_task_attachment'),
      inputSchema: z.object({
        task_id: z.string().uuid().describe('Task to attach the file to.'),
        url: z
          .string()
          .optional()
          .describe('Public or signed https URL. The server downloads it. Pass this or data_base64, not both.'),
        data_base64: z
          .string()
          .optional()
          .describe('Raw base64 file bytes. Do not include a data: URL prefix.'),
        content_type: z.enum(mediaContentTypes).describe('MIME type. Must match the file bytes.'),
        filename: z
          .string()
          .optional()
          .describe('Original filename. Only a matching extension is kept; the stored name is a random id.'),
      }),
    },
    async (args) => asTool(await addTaskAttachment(store, args)),
  );

  server.registerTool(
    'list_members',
    {
      ...described('list_members'),
      inputSchema: z.object(circleTarget),
    },
    async (args) => asTool(await listMembers(store, args)),
  );

  server.registerTool(
    'list_today',
    {
      ...described('list_today'),
      inputSchema: z.object({
        day: z
          .string()
          .optional()
          .describe('Date as YYYY-MM-DD. Defaults to today in UTC. Pass the person\'s local date to match the app.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. A day after this is a plan and is not prepared. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await listToday(store, args)),
  );

  server.registerTool(
    'add_today_item',
    {
      ...described('add_today_item'),
      inputSchema: z.object({
        day: z
          .string()
          .optional()
          .describe('Date as YYYY-MM-DD. Defaults to today in UTC. The day after local_today is tomorrow and is not prepared.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date. Pass it when day is tomorrow.'),
        text: z.string().nullable().optional().describe('Free-text line. Pass text or task_id, not both.'),
        task_id: z.string().uuid().nullable().optional().describe('A task the person can see. Pass text or task_id, not both.'),
      }),
    },
    async (args) => asTool(await addTodayItem(store, args)),
  );

  server.registerTool(
    'dismiss_today_item',
    {
      ...described('dismiss_today_item'),
      inputSchema: z.object({
        item_id: z.string().describe('Line id from list_today. Not a preview id.'),
      }),
    },
    async (args) => asTool(await dismissTodayItem(store, args)),
  );

  server.registerTool(
    'restore_today_item',
    {
      ...described('restore_today_item'),
      inputSchema: z.object({
        item_id: z.string().describe('Line id that dismiss_today_item took off its day.'),
      }),
    },
    async (args) => asTool(await restoreTodayItem(store, args)),
  );

  server.registerTool(
    'move_today_item_to_day',
    {
      ...described('move_today_item_to_day'),
      inputSchema: z.object({
        item_id: z.string().describe('Line id from list_today. Not a preview id.'),
        day: z
          .string()
          .describe('Destination date as YYYY-MM-DD. Must be local_today or the next day.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date. Pass it so tomorrow is the next local day.'),
      }),
    },
    async (args) => asTool(await moveTodayItem(store, args)),
  );

  server.registerTool(
    'list_open_past_today',
    {
      ...described('list_open_past_today'),
      inputSchema: z.object({
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Lines on earlier days are listed. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await listOpenPastToday(store, args)),
  );

  server.registerTool(
    'check_today_item',
    {
      ...described('check_today_item'),
      inputSchema: z.object({
        item_id: z.string().describe('Line id from list_today or list_open_past_today. Not a preview id.'),
        complete_task: z
          .boolean()
          .optional()
          .describe('When true (the default) and the line is a task, mark that task done. Pass false to tick the line only.'),
      }),
    },
    async (args) => asTool(await checkTodayItem(store, args)),
  );

  server.registerTool(
    'list_today_suggestions',
    {
      ...described('list_today_suggestions'),
      inputSchema: z.object({
        day: z
          .string()
          .optional()
          .describe('Date as YYYY-MM-DD. Defaults to local_today. Today or the next day. Yesterday returns nothing.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await listTodaySuggestions(store, args)),
  );

  server.registerTool(
    'dismiss_today_suggestion',
    {
      ...described('dismiss_today_suggestion'),
      inputSchema: z.object({
        task_id: z.string().uuid().describe('Action id from list_today_suggestions.'),
        day: z
          .string()
          .optional()
          .describe('The suggestion day as YYYY-MM-DD. Defaults to local_today. Use the next day to hide a tomorrow suggestion only.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await dismissTodaySuggestion(store, args)),
  );

  server.registerTool(
    'convert_today_item_to_task',
    {
      ...described('convert_today_item_to_task'),
      inputSchema: z.object({
        item_id: z.string().describe('Plain Today line id from list_today. Not a preview id.'),
        ...circleTarget,
      }),
    },
    async (args) => asTool(await convertTodayItemToTask(store, args)),
  );

  server.registerTool(
    'set_today_picks',
    {
      ...described('set_today_picks'),
      inputSchema: z.object({
        item_ids: z
          .array(z.string())
          .max(200)
          .describe('Line ids from list_today: the whole set of focus picks, any number. New picks rise to the top of the day in this order. An empty list clears the picks.'),
        day: z
          .string()
          .optional()
          .describe('Date as YYYY-MM-DD. local_today or the next day. Defaults to local_today.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await setTodayPicks(store, args)),
  );

  server.registerTool(
    'add_routine',
    {
      ...described('add_routine'),
      inputSchema: z.object({
        text: z.string().describe('The routine, in the person\'s own words.'),
        section: z.enum(['morning', 'evening']).describe('Morning or Evening routine.'),
        days: z
          .array(z.string())
          .optional()
          .describe('Weekday names, like ["mon", "wed", "fri"]. Leave out for every day.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await addRoutine(store, args)),
  );

  server.registerTool(
    'list_routines',
    {
      ...described('list_routines'),
      inputSchema: z.object({}),
    },
    async () => asTool(await listRoutines(store)),
  );

  server.registerTool(
    'list_focus_sessions',
    {
      ...described('list_focus_sessions'),
      inputSchema: z.object({
        task_id: z.string().uuid().optional().describe('One action. Leave out for every action on that day.'),
        day: z.string().optional().describe('Date as YYYY-MM-DD. Defaults to local_today.'),
        local_today: z
          .string()
          .optional()
          .describe('The person\'s local today as YYYY-MM-DD. Defaults to the UTC date.'),
      }),
    },
    async (args) => asTool(await listFocusSessions(store, args)),
  );

  server.registerTool(
    'add_inbox_item',
    {
      ...described('add_inbox_item'),
      inputSchema: z.object({
        text: z.string().describe('The line to capture, in the person\'s own terms. 1 to 4000 characters.'),
        source: z
          .string()
          .optional()
          .describe('Optional short tag for where it came from (your tool or app name). Up to 60 characters.'),
      }),
    },
    async (args) => asTool(await addInboxItem(store, args)),
  );

  server.registerTool(
    'invite_to_circle',
    {
      ...described('invite_to_circle'),
      inputSchema: z.object({
        ...circleTarget,
        email: z.string().describe('Email address to invite.'),
        role: z.enum(['admin', 'member', 'viewer']).optional().describe('Defaults to member.'),
        agent: z
          .boolean()
          .optional()
          .describe('Mark this invite as an agent (a bot). Defaults to false, a human invite. Copied onto the membership when they join.'),
        project_ids: z
          .array(z.string().uuid())
          .optional()
          .describe('Optional projects to limit this member to when they accept. Omit it and they see the whole circle.'),
      }),
    },
    async (args) => asTool(await inviteToCircle(store, args)),
  );

  server.registerTool(
    'list_projects',
    {
      ...described('list_projects'),
      inputSchema: z.object({
        ...circleTarget,
        include_archived: z.boolean().optional().describe('Include archived projects. Defaults to false.'),
      }),
    },
    async (args) => asTool(await listProjects(store, args)),
  );

  server.registerTool(
    'create_project',
    {
      ...described('create_project'),
      inputSchema: z.object({
        ...circleTarget,
        name: z.string().describe('Project name, up to 80 characters.'),
        color: z
          .string()
          .optional()
          .describe('Accent colour, same set as a circle. Defaults to sage.'),
        description: z.string().nullable().optional().describe('Optional longer note about the project.'),
      }),
    },
    async (args) => asTool(await createProject(store, args)),
  );

  server.registerTool(
    'update_project',
    {
      ...described('update_project'),
      inputSchema: z.object({
        project_id: z.string().uuid(),
        name: z.string().optional().describe('New name, up to 80 characters.'),
        color: z.string().optional().describe('New accent colour.'),
        description: z.string().nullable().optional().describe('New description. Null clears it.'),
        archived: z.boolean().optional().describe('True archives the project. False restores it.'),
      }),
    },
    async (args) => asTool(await updateProject(store, args)),
  );

  server.registerTool(
    'set_member_projects',
    {
      ...described('set_member_projects'),
      inputSchema: z.object({
        ...circleTarget,
        user: z.string().describe('Member id or display name.'),
        project_ids: z
          .array(z.string().uuid())
          .describe('Full allow-list. An empty array lets them see the whole circle.'),
      }),
    },
    async (args) => asTool(await setMemberProjects(store, args)),
  );

  server.registerTool(
    'list_goals',
    {
      ...described('list_goals'),
      inputSchema: z.object({ ...circleTarget }),
    },
    async (args) => asTool(await listGoals(store, args)),
  );

  server.registerTool(
    'create_goal',
    {
      ...described('create_goal'),
      inputSchema: z.object({
        ...circleTarget,
        title: z.string().describe('What the goal is, up to 200 characters.'),
        description: z.string().nullable().optional().describe('Why it matters. Optional, up to 4000 characters.'),
        outcome: z
          .string()
          .optional()
          .describe('For a written goal: the line that will be true when it is reached. Do not combine with target_value.'),
        target_value: z
          .number()
          .optional()
          .describe('For a counted goal: the figure to reach, above zero. Do not combine with outcome.'),
        current_value: z.number().optional().describe('Counted goals: where it stands now. Defaults to 0.'),
        unit: z
          .string()
          .nullable()
          .optional()
          .describe('Counted goals: what is counted (paying users, kg) or, for currency, the symbol (€).'),
        number_format: z
          .enum(['plain', 'currency', 'percent'])
          .optional()
          .describe('Counted goals: how the figures read. Defaults to plain.'),
        project_ids: z
          .array(z.string().uuid())
          .optional()
          .describe('Projects in the same circle that serve this goal.'),
      }),
    },
    async (args) => asTool(await createGoal(store, args)),
  );

  server.registerTool(
    'update_goal',
    {
      ...described('update_goal'),
      inputSchema: z.object({
        goal_id: z.string().uuid(),
        circle_id: z.string().uuid().optional().describe('Move the goal to this circle.'),
        title: z.string().optional(),
        description: z.string().nullable().optional().describe('Null clears it.'),
        outcome: z.string().optional().describe('Written goals only.'),
        target_value: z.number().optional().describe('Counted goals only. Above zero.'),
        current_value: z.number().optional().describe('Counted goals only.'),
        unit: z.string().nullable().optional().describe('Counted goals only.'),
        number_format: z.enum(['plain', 'currency', 'percent']).optional().describe('Counted goals only.'),
        reached: z.boolean().optional().describe('True marks it reached; false puts it back in play.'),
        project_ids: z
          .array(z.string().uuid())
          .optional()
          .describe("Full list of linked projects, all in the goal's circle. Empty unlinks every project."),
      }),
    },
    async (args) => asTool(await updateGoal(store, args)),
  );

  server.registerTool(
    'list_notes',
    {
      ...described('list_notes'),
      inputSchema: z.object({ ...circleTarget }),
    },
    async (args) => asTool(await listNotes(store, args)),
  );

  server.registerTool(
    'get_note',
    {
      ...described('get_note'),
      inputSchema: z.object({
        note_id: z.string().uuid(),
      }),
    },
    async (args) => asTool(await getNote(store, args)),
  );

  server.registerTool(
    'create_note',
    {
      ...described('create_note'),
      inputSchema: z.object({
        ...circleTarget,
        title: z.string().optional().describe('Optional title, up to 200 characters. Empty is allowed.'),
        body: z.string().optional().describe('Optional body, up to 20000 characters.'),
        pinned: z.boolean().optional().describe('Pin the note to the top of the circle. Defaults to false.'),
      }),
    },
    async (args) => asTool(await createNote(store, args)),
  );

  server.registerTool(
    'update_note',
    {
      ...described('update_note'),
      inputSchema: z.object({
        note_id: z.string().uuid(),
        title: z.string().optional().describe('New title, up to 200 characters. Empty is allowed.'),
        body: z.string().optional().describe('New body, up to 20000 characters.'),
        pinned: z.boolean().optional().describe('True pins the note. False unpins it.'),
      }),
    },
    async (args) => asTool(await updateNote(store, args)),
  );

  server.registerTool(
    'pin_note',
    {
      ...described('pin_note'),
      inputSchema: z.object({
        note_id: z.string().uuid(),
        pinned: z.boolean().describe('True pins the note to the top. False unpins it.'),
      }),
    },
    async (args) => asTool(await pinNote(store, args)),
  );

  server.registerTool(
    'delete_note',
    {
      ...described('delete_note'),
      inputSchema: z.object({
        note_id: z.string().uuid(),
      }),
    },
    async (args) => asTool(await deleteNote(store, args)),
  );

  return server;
}

const mediaContentTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const satisfies readonly TaskMediaContentType[];

const limitField = z
  .number()
  .int()
  .min(1)
  .max(200)
  .optional()
  .describe('How many tasks to return. Default 50, maximum 200.');

function asTool(result: ToolResult<unknown>) {
  if (!result.ok) {
    return { isError: true as const, content: [{ type: 'text' as const, text: result.error }] };
  }
  return { content: [{ type: 'text' as const, text: JSON.stringify(result.data, null, 2) }] };
}

function isStore(value: unknown): value is TroveStore {
  return value != null && typeof value === 'object' && 'listCircles' in value && 'userId' in value;
}

function described(name: keyof typeof toolMetadata) {
  const meta: ToolMetadata = toolMetadata[name];
  return {
    title: meta.title,
    description: toolDescriptions[name],
    annotations: {
      title: meta.title,
      readOnlyHint: meta.readOnlyHint,
      destructiveHint: meta.destructiveHint,
      idempotentHint: meta.idempotentHint,
      openWorldHint: meta.openWorldHint,
    },
  };
}

function productionDeps(): McpDeps {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const siteUrl = (Deno.env.get('TROVE_SITE_URL') ?? DEFAULT_SITE_URL).replace(/\/$/, '');
  const resourceUrl = canonicalMcpResourceUrl({
    resourceUrl: Deno.env.get('TROVE_MCP_RESOURCE_URL'),
    supabaseUrl,
  });
  return {
    resourceUrl,
    authorizationServerUrl: authorizationServerIssuer(supabaseUrl),
    siteUrl,
    documentationUrl: `${siteUrl}/docs/mcp`,
    authenticatePersonal: async (token) => {
      const caller = await authenticate(token);
      if (!caller) return null;
      return { userId: caller.userId, accessToken: caller.accessToken, clientId: caller.userId, scopes: ['trove'] };
    },
    authenticateOauth: async (token) => {
      const jwks = await loadSupabaseJwks(supabaseUrl);
      const verified = await verifySupabaseAccessJwt(token, { supabaseUrl, resource: resourceUrl, jwks });
      if (!verified.ok) return null;
      const env = readEnv();
      const active = await oauthSessionIsActive({
        token,
        sessionId: verified.sessionId,
        supabaseUrl: env.url,
        apiKey: env.anonKey,
      });
      if (!active) return null;
      return {
        userId: verified.userId,
        accessToken: token,
        clientId: verified.clientId,
        scopes: verified.scopes,
        expiresAt: verified.expiresAt,
      };
    },
    openStore: (userId, accessToken) => supabaseStore(userId, accessToken),
  };
}

function metadataResponse(deps: McpDeps): Response {
  const body = protectedResourceMetadata({
    resourceUrl: deps.resourceUrl,
    authorizationServerUrl: deps.authorizationServerUrl,
    documentationUrl: deps.documentationUrl,
  });
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
  });
}

function unauthorized(deps: McpDeps, tokenPresented: boolean): Response {
  const challenge = wwwAuthenticate({
    resourceMetadataUrl: resourceMetadataUrl(deps.resourceUrl),
    ...(tokenPresented ? { error: 'invalid_token' as const, description: UNAUTHORIZED_DESCRIPTION } : {}),
  });
  const body = tokenPresented
    ? { error: 'invalid_token', error_description: UNAUTHORIZED_DESCRIPTION }
    : { error_description: UNAUTHORIZED_DESCRIPTION };
  return new Response(JSON.stringify(body), {
    status: 401,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'WWW-Authenticate': challenge,
    },
  });
}

function jsonRpcError(id: string | number | null, message: string, reason: string): Response {
  return new Response(jsonRpcErrorBody(id, message, { reason }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function actionable(response: Response, rpcId: string | number | null): Promise<Response> {
  if (response.status < 500) return response;
  const body = await response.text();
  const rewritten = rewriteInternalErrorBody(response.status, body, rpcId);
  if (!rewritten) {
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  return new Response(rewritten, { status: 500, headers: { 'Content-Type': 'application/json' } });
}

async function requestRpcId(req: Request): Promise<string | number | null> {
  if (req.method !== 'POST') return null;
  try {
    return readJsonRpcId(await req.clone().text());
  } catch {
    return null;
  }
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
