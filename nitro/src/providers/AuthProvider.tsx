import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { daysSince, identify, resetAnalytics } from '@/lib/analytics';
import { parseAuthCallback } from '@/lib/authLink';
import { getInitialURL, onURL } from '@/platform/linking';
import { supabase } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  userId: string | null;
  initializing: boolean;
  /** True after a password-recovery link has established a session. */
  recovery: boolean;
  clearRecovery: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function consumeAuthUrl(url: string | null, onRecovery: () => void) {
  const parsed = parseAuthCallback(url);
  if (!parsed) return;
  if (parsed.type === 'recovery') onRecovery();
  if (parsed.code) {
    await supabase.auth.exchangeCodeForSession(parsed.code);
    return;
  }
  if (parsed.accessToken && parsed.refreshToken) {
    await supabase.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const initialUrl = await getInitialURL();
      await consumeAuthUrl(initialUrl, () => {
        if (mounted) setRecovery(true);
      });
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      setInitializing(false);
    })();

    const stopListening = onURL((url) => {
      void consumeAuthUrl(url, () => setRecovery(true));
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });

    return () => {
      mounted = false;
      stopListening();
      sub.subscription.unsubscribe();
    };
  }, []);

  // Analytics knows the person only by their Supabase user id.
  const analyticsUserId = session?.user.id ?? null;
  const signedUpAt = session?.user.created_at ?? null;
  useEffect(() => {
    if (analyticsUserId) identify(analyticsUserId, { days_since_signup: daysSince(signedUpAt) });
  }, [analyticsUserId, signedUpAt]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      userId: session?.user.id ?? null,
      initializing,
      recovery,
      clearRecovery: () => setRecovery(false),
      signOut: async () => {
        resetAnalytics();
        setRecovery(false);
        await supabase.auth.signOut();
      },
    }),
    [session, initializing, recovery],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
