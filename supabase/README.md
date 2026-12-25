# Supabase setup

Apply these files, in this order, to an empty project (the `auth` and `storage` schemas already exist). Do not run `supabase/tests/bootstrap.sql` on a hosted project. That file is a plain-Postgres stand-in for local checks only.

1. `supabase/migrations/0001_core_schema.sql`
2. `supabase/migrations/0002_functions_triggers.sql`
3. `supabase/migrations/0003_rls_policies.sql`
4. `supabase/migrations/0004_function_hardening.sql`
5. `supabase/migrations/0005_task_attachments.sql`
6. `supabase/migrations/0006_avatars.sql`
7. `supabase/migrations/0007_user_task_week_plans.sql`
8. `supabase/migrations/0008_account_privacy_and_grants.sql`
9. `supabase/migrations/0009_account_deletion_via_storage_api.sql`
10. `supabase/migrations/0010_advisor_rls_and_indexes.sql`
11. `supabase/migrations/0011_api_tokens_and_move_task.sql`
12. `supabase/migrations/0012_api_token_limits.sql`
13. `supabase/migrations/0013_transactional_emails.sql`
14. `supabase/migrations/0014_task_recurrence.sql`
15. `supabase/migrations/0015_bulk_update_tasks.sql`
16. `supabase/migrations/0016_my_week_beta.sql`
17. `supabase/migrations/0017_task_rank.sql`
18. `supabase/migrations/0018_task_rank_trigger_fix.sql`
19. `supabase/migrations/0019_task_rank_admin.sql`

On the hosted project, migrations 0001–0011 are already applied. Apply `0012_api_token_limits.sql` on its own (SQL editor or `supabase db push` against that project). Do not re-run earlier migrations, and do not run `supabase/seed.sql` or `supabase/tests/bootstrap.sql` there.

`0015_bulk_update_tasks.sql` adds `bulk_update_tasks`, one update for assigning or completing many tasks. It runs as the caller, so row level security still applies. Completing a repeating task is a normal status update and still spawns the next occurrence.

`0016_my_week_beta.sql` adds `profiles.my_week_enabled`, default false. The app hides My Week until that person turns it on under Account → Beta features.

`0017_task_rank.sql` adds `tasks.rank`, a fractional index shared by everyone in the circle. Existing rows keep their old order (priority, then position, then creation time) inside each due date. Inserts without a rank, including a spawned repeat, land at the bottom of that circle and due date. Changing the due date or moving circles without a new rank does the same. Deploy the `mcp` function after this migration so list results include `rank`.

`0018_task_rank_trigger_fix.sql` lets a signed-in user change a due date. Rank stays where it is unless the task moves to another circle.

`0019_task_rank_admin.sql` lets only an owner or admin change `tasks.rank`. Members can still edit the other columns. A new task and a move between circles still receive a rank from the database.

`0046_notes.sql` adds circle notes: a flat scratchpad in each circle, with pinned notes first and the rest ordered by most recently updated. Members read; owners, admins, and members write. Apply it on the hosted project, then deploy the `mcp` function so the note tools are available:

```bash
supabase functions deploy mcp --no-verify-jwt
```

`0045_planner_best_day.sql` builds the Planner's "best day" shape. `today_routines.section` (`morning` or `evening`, default `morning`) puts every routine in the Morning or Evening section; `add_today_routine` and `set_today_routine_section` create and move them, and `set_today_repeat` takes an optional section. `profiles.evening_starts_at` (default 18:00) is when the Evening section opens. `today_items.focus_slot` (1–3) marks Today's 3; `set_focus_picks` sets a day's picks and stamps `today_day_state.picked_at`. Moving or dismissing a line clears its slot. `focus_sessions` holds personal 30-minute focus sessions: `start_focus_session`, `complete_focus_session`, `stop_focus_session` and `list_focus_state` (which completes an expired session lazily, so no cron is needed). `planner_finish_stats` returns the soft guardrail's baseline. Existing routines all start in Morning; the app offers a one-time review. Test with `supabase/tests/planner_best_day.sql` on a local database only. Apply it on the hosted project, then deploy the `mcp` function so `list_today` returns sections and picks:

```bash
supabase functions deploy mcp --no-verify-jwt
```

`0042_repeat_after_completion.sql` changes how repeating actions come back. A repeat with no due date (the usual chore) is not re-inserted when it is ticked. The done row gets `next_occurrence_at` (tick time plus N days, weeks or months), and `spawn_due_occurrences()` inserts the next occurrence once that time passes, with no due date and the done row's rank (a fresh key just above it if another open action now holds that rank). A repeat with a due date is still inserted straight away, on the first date after today, with the same rank. Re-opening the done row cancels a pending occurrence. On the hosted project the migration enables `pg_cron` and schedules `trove-spawn-repeats` every minute; plain Postgres skips that and the tests call the function directly. Deploy the `mcp` function after it so task results include `next_occurrence_at`.

Migrations `0020` through `0027` follow in filename order. `0026_today.sql` adds the private Today list (`today_routines`, `today_items`, `today_days`) and `ensure_today`. `0027_today_tomorrow.sql` lets a future day be planned without preparing it, and places rolled-over lines under routines and plans when that day arrives. Apply `0027` before deploying the MCP function so `list_today` and `add_today_item` follow those rules:

```bash
supabase functions deploy mcp --no-verify-jwt
```

`0029_today_not_today.sql` adds `today_items.dismissed_at` plus `dismiss_today_item` and `restore_today_item`. Not today sets that timestamp. The task stays in its circle, with the same due date and status, and a routine keeps repeating on later days. Unticked dismissed lines do not roll forward. Apply `0029` on the hosted project before deploying the `mcp` function, so `dismiss_today_item`, `restore_today_item`, and `move_today_item_to_day` match the app. This repository does not apply that migration for you.

`0030_today_yesterday_review.sql` stops `ensure_today` from moving unticked lines onto the new day. Those lines stay put. It also makes `delete_today_item` dismiss a repeating line instead of stopping the routine, and adds `skip_today_routine` for a preview that has no row yet. Apply `0030` on the hosted project yourself after merge, before deploying the `mcp` function. This repository does not apply it.

`0033_today_suggestions_mine_order.sql` changes `list_today_suggestions` so the frozen set is the top of Mine, in Mine's order, instead of a due-date score. `0034_today_suggestions_tomorrow.sql` lets that same function offer tomorrow as well as today. Each day keeps its own frozen set. Tomorrow skips actions already on today or tomorrow, and it does not prepare the day. Apply `0032`, `0033`, and `0034` on the hosted project before deploying the `mcp` function at 1.8.2. This repository does not apply them.

`0014_task_recurrence.sql` adds repeating tasks. It is applied on the hosted project. Completing a repeating task inserts the next occurrence in the database, including when it is completed through the MCP server. `create_task`, `create_tasks_bulk`, and `update_task` accept `repeat_unit`, `repeat_interval`, and `repeat_weekday`. Task results include those fields and `recurrence_series_id`. `recurrence_source_id` stays server-only.

`supabase/seed.sql` loads demo people with a known password. Use it only on a local database. Do not run it on the production project.

The app talks to the project with the public anon key (`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`). Preview and production EAS builds read those from `eas.json`. Local runs read a gitignored `.env`. `.env.example` stays placeholders.

## Auth dashboard

Email and password only. Sign in with Apple is not used, so leave that provider off.

- Enable email sign-up.
- Minimum password length: 6.
- Confirm email can stay on. If it is on, sign-up finishes only after the person opens the confirmation link, then signs in. The app already handles a sign-up that returns no session.
- Site URL: `trove://` while there is no hosted web origin. Add the production web origin here when you have one.
- Additional redirect URLs:
  - `trove://`
  - `trove://reset-password`
  - `trove://**`
  - `http://localhost:8081/**`
  - the production web origin, with `/**`, when you have one
- Password recovery uses `Linking.createURL('/reset-password')`, which is `trove://reset-password` in the native app and the web origin plus `/reset-password` in the browser.
- Email confirmation uses `Linking.createURL('/')`.
- Keep `{{ .ConfirmationURL }}` in the confirmation and recovery email templates. Do not strip the token from the link. The branded templates live in `supabase/templates/` (see Email below).

The deep link scheme is `trove`, from `app.json`.

## Edge functions

`supabase/functions/delete-account` deletes the signed-in account. `verify_jwt` is **true** (`supabase/config.toml`). Deploy it after migration 0009:

```bash
supabase functions deploy delete-account
```

`SUPABASE_SERVICE_ROLE_KEY` is provided on hosted Supabase. The function removes the caller's `avatars` and `task-media` files through the Storage API, calls `public.delete_account_data` as the service role, then `auth.admin.deleteUser`. Do not grant `delete_account_data` to `authenticated`. A SQL `DELETE FROM storage.objects` fails on the hosted project even when it matches zero rows (`storage.protect_delete`).

`supabase/functions/enrich-task` polishes a captured task when `OPENAI_API_KEY` is set. `verify_jwt` is true. The app still saves the task if the function is missing or the key is unset.

`supabase/functions/mcp` is the remote MCP server (Streamable HTTP). `verify_jwt` is **false**. Callers send a personal access token (`trove_…`) or a Supabase OAuth access token. A personal token is hashed, then exchanged for a short-lived user JWT. An OAuth token is verified against the project JWKS and used as that user JWT. Either way, queries run as the person, so row level security still applies. The function does not create an Auth session. `create_circle` inserts a space the way the app does, and `add_task_attachment` uploads to the private `task-media` bucket as that user. Deploy it only after migration 0012. Apply migration `0024_invite_rate_limit.sql` before relying on the invite cap inside the function. The email sender still skips invite mail over the same daily cap if that migration is not applied yet.

Hosted Supabase rejects function secrets whose names start with `SUPABASE_`. Set `TROVE_JWT_SIGNING_KEY` to the private JWK of the active ES256 signing key (the one you imported; `kid` must match). The legacy HS256 secret is `previously_used` and still verifies, so `TROVE_JWT_SECRET` is the alternative. Do not commit either value. `SUPABASE_JWT_SECRET` and `SUPABASE_JWT_SIGNING_KEY` are read only when the `TROVE_` name is unset, for local dev.

```bash
supabase secrets set TROVE_JWT_SIGNING_KEY='{"kty":"EC","kid":"…","crv":"P-256","x":"…","y":"…","d":"…"}'
supabase functions deploy mcp --no-verify-jwt
```

The `--no-verify-jwt` flag is required even though `config.toml` sets `verify_jwt = false`. If the gateway answers `Invalid JWT` or `Missing authorization` before the function logs anything, verification is still on.

Hosted Supabase injects `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. If neither Trove secret is set, a personal token gets a JSON-RPC error whose `data.reason` is `server_misconfigured`. See `docs/MCP.md`.

`TROVE_MCP_RESOURCE_URL` is the public MCP resource URL (no trailing slash). Production is `https://mcp.troving.app/mcp`. A Cloudflare Worker there proxies to this function, including the protected-resource metadata paths. If the secret is unset, the function falls back to `$SUPABASE_URL/functions/v1/mcp`. Do not hardcode the host in the function. `TROVE_SITE_URL` is the product website used for server icons and the docs link. It defaults to `https://troving.app`.

OAuth access tokens are checked with GoTrue `GET /auth/v1/user` so a revoked grant stops working within about a minute. That result is cached in the isolate for 60 seconds. Personal tokens still go through `api_tokens`.

OAuth itself is turned on in the Supabase dashboard, not by this function. The exact switches are listed in `docs/MCP.md`. Do not change Auth settings from a script.

Public server URL: `https://mcp.troving.app/mcp`

Function URL behind the worker: `https://pxjqqogxemsmufopmlsv.supabase.co/functions/v1/mcp`

People create tokens in the app under Account → Connect an AI assistant. Do not put the service role key in any client config.

## Email

Trove sends through Resend from its own domain, kept apart from The React Native Rewind newsletter (separate Resend domain and a sending-only API key restricted to it). The sender is `hello@trove.thereactnativerewind.com` (DNS in the thereactnativerewind.com Cloudflare zone). Welcome and invite emails set Reply-To `luke@thereactnativerewind.com` (`TROVE_EMAIL_REPLY_TO`). Supabase Auth SMTP has no Reply-To setting, so auth emails carry none.

**Auth emails** (confirm sign-up, password reset, magic link, email change, invite, reauthentication) go through Supabase Auth's custom SMTP:

- Host `smtp.resend.com`, port `465`, user `resend`, password = the Trove-only Resend API key (sending access, restricted to the Trove domain).
- Sender `hello@trove.thereactnativerewind.com`, name `Trove`.
- Email rate limit raised to 30 per hour (the default mailer allows 2).
- Templates and subjects: `supabase/templates/*.html`, generated from `supabase/functions/_shared/emailCopy.ts` by `deno run --allow-write supabase/templates/build.ts`. `config.toml` points at them.

Confirm email stays on. The App Review demo account is already confirmed.

**Welcome and circle invite emails** come from the `send-email` edge function:

- Migration 0013 adds triggers: `on_auth_user_confirmed` (email_confirmed_at goes from null to set) and `on_auth_user_created_confirmed` (account created already confirmed) send `{ type: "welcome", user_id }`; `invites_send_email` sends `{ type: "invite", invite_id }` for each new pending invite. They post through `pg_net` with the `x-trove-hook-secret` header.
- The function reads the address, names and token with the service role, so the trigger payload cannot choose a recipient. Invite emails are capped at 25 per inviter per 24 hours. Resend idempotency keys stop duplicates.
- Links go to the website's `/open` page (`<TROVE_SITE_URL>/open?to=invite%2F<token>`, built by `_shared/site.ts`). Email and chat apps drop `trove://` links, and a bare redirect to `trove://` shows a blank page wherever the app is not installed (desktop browsers, Gmail's in-app browser). The page has an "Open in Trove" button (`trove://invite/<token>`) and the download links. Supabase serves function GET responses as `text/plain`, so the landing page cannot be an edge function.
- The `open` function now only forwards old email links (`/functions/v1/open?to=invite/<token>`) to that website page, so emails already sent keep working.

Set once per project (values never committed):

```bash
supabase secrets set RESEND_API_KEY=re_... TROVE_EMAIL_HOOK_SECRET=<random hex>
supabase functions deploy send-email --no-verify-jwt
supabase functions deploy open --no-verify-jwt
```

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/send-email', 'trove_email_hook_url');
select vault.create_secret('<same TROVE_EMAIL_HOOK_SECRET>', 'trove_email_hook_secret');
```

Optional function secrets: `TROVE_EMAIL_FROM`, `TROVE_EMAIL_REPLY_TO`, `TROVE_SITE_URL` (defaults to `https://troving.app`).
