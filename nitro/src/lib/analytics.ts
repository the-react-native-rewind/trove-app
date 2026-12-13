import { Platform } from 'nitro-ui-core';

import { env } from '@/env.generated';
import { storage as AsyncStorage } from '@/platform/storage';

/**
 * Product analytics: a thin PostHog client over its public capture API.
 *
 * Only named events from the Planner and onboarding are sent. There is no
 * autocapture, no session replay and nothing typed by the person. The only
 * identifier is the Supabase user id (never an email). Nothing is sent when
 * EXPO_PUBLIC_POSTHOG_KEY is unset, or in development unless
 * EXPO_PUBLIC_POSTHOG_DEV=1.
 *
 * Calls are fire-and-forget and batched; a failed flush drops the batch
 * rather than retrying forever.
 */

export type AnalyticsPlatform = 'ios' | 'mac' | 'web' | 'android';

export type AnalyticsEvent =
  | 'onboarding_step_viewed'
  | 'onboarding_step_completed'
  | 'onboarding_skipped'
  | 'onboarding_completed'
  | 'routine_created'
  | 'routine_section_changed'
  | 'routine_migration_reviewed'
  | 'planner_morning_folded'
  | 'planner_section_toggled'
  | 'picks_completed'
  | 'focus_session_started'
  | 'focus_session_completed'
  | 'focus_session_abandoned'
  | 'break_suggestion_shown'
  | 'break_suggestion_acted'
  | 'guardrail_shown'
  | 'evening_completed'
  | 'day_closed'
  | 'line_ticked';

export type EventProps = Record<string, string | number | boolean | null | undefined>;

type Captured = {
  event: string;
  properties: Record<string, unknown>;
  timestamp: string;
};

// NitroUI has no process.env: values come from the generated env file, which
// scripts/gen-env.ts writes from the repo's .env (EXPO_PUBLIC_* only).
const KEY = env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
const HOST = (env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com').replace(/\/+$/, '');
const DEV_ON = env.EXPO_PUBLIC_POSTHOG_DEV === '1';
const ANON_KEY = 'analytics.anonId';
const FLUSH_MS = 4000;
const MAX_BATCH = 50;

export function analyticsEnabled(): boolean {
  if (!KEY) return false;
  const dev = (globalThis as { __DEV__?: boolean }).__DEV__ === true;
  if (dev && !DEV_ON) return false;
  return true;
}

export function analyticsPlatform(): AnalyticsPlatform {
  return Platform.OS === 'android' ? 'android' : 'ios';
}

let distinctId: string | null = null;
let anonId: string | null = null;
let superProps: EventProps = {};
let queue: Captured[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function randomId(): string {
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function ensureAnonId(): Promise<string> {
  if (anonId) return anonId;
  try {
    const stored = await AsyncStorage.getItem(ANON_KEY);
    anonId = stored || randomId();
    if (!stored) await AsyncStorage.setItem(ANON_KEY, anonId);
  } catch {
    anonId = randomId();
  }
  return anonId;
}

/** Drop undefined values; keep everything else as given. */
export function cleanProps(props: EventProps | undefined): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** The body PostHog's /batch/ endpoint takes. Pure, for tests. */
export function captureBody(apiKey: string, batch: readonly Captured[]) {
  return { api_key: apiKey, batch };
}

/** Whole days between signup and now, for the days_since_signup super-property. */
export function daysSince(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  return Math.max(0, Math.floor((now - then) / 86_400_000));
}

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, FLUSH_MS);
}

export async function flush(): Promise<void> {
  if (!analyticsEnabled() || queue.length === 0) return;
  const batch = queue.slice(0, MAX_BATCH);
  queue = queue.slice(MAX_BATCH);
  try {
    await fetch(`${HOST}/batch/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(captureBody(KEY, batch)),
    });
  } catch {
    // Dropped: analytics must never get in the way.
  }
  if (queue.length > 0) schedule();
}

export function track(event: AnalyticsEvent, props?: EventProps): void {
  if (!analyticsEnabled()) return;
  void (async () => {
    const id = distinctId ?? (await ensureAnonId());
    queue.push({
      event,
      timestamp: new Date().toISOString(),
      properties: {
        distinct_id: id,
        $lib: 'trove-app',
        platform: analyticsPlatform(),
        app_version: null,
        app_build: 'nitro',
        ...cleanProps(superProps),
        ...cleanProps(props),
      },
    });
    schedule();
  })();
}

/** After sign-in. Links earlier anonymous events (welcome, name) to the user. */
export function identify(userId: string, props?: EventProps): void {
  if (!analyticsEnabled()) return;
  if (distinctId === userId) {
    if (props) superProps = { ...superProps, ...props };
    return;
  }
  void (async () => {
    const anon = await ensureAnonId();
    distinctId = userId;
    if (props) superProps = { ...superProps, ...props };
    queue.push({
      event: '$identify',
      timestamp: new Date().toISOString(),
      properties: { distinct_id: userId, $anon_distinct_id: anon },
    });
    schedule();
  })();
}

/** Super-properties sent with every later event (is_pro, days_since_signup). */
export function setSuperProps(props: EventProps): void {
  superProps = { ...superProps, ...props };
}

/** On sign-out: forget the user and start a new anonymous id. */
export function resetAnalytics(): void {
  void flush();
  distinctId = null;
  superProps = {};
  anonId = randomId();
  void AsyncStorage.setItem(ANON_KEY, anonId).catch(() => undefined);
}
