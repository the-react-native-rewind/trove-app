// Ported from src/app/oauth/consent.tsx.
//
// Changed for NitroUI:
// - `followRedirect` always opens the URL through the system. The Expo
//   version assigned `window.location` on web first.
// - Route parameters are single strings here, so `firstParam` only trims.

import { View } from 'nitro-ui-renderer'
import { useEffect, useState } from 'react'

import { describeScope, splitScopes } from '@/lib/oauthScopes'
import { clearOAuthConsent, rememberOAuthConsent } from '@/lib/pendingOAuth'
import { supabase } from '@/lib/supabase'
import { useNav, useParams } from '@/nav/navigation'
import { openURL } from '@/platform/linking'
import { useAuth } from '@/providers/AuthProvider'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { RemoteImage } from '@/ui/RemoteImage'
import { Screen } from '@/ui/Screen'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'

type ConsentDetails = {
  authorizationId: string
  clientName: string
  logoUri: string
  redirectHost: string
  scopes: string[]
}

export function OAuthConsent() {
  const colors = useColors()
  const nav = useNav()
  const { session, initializing } = useAuth()
  const params = useParams<'OAuthConsent'>()
  const authorizationId = firstParam(params.authorization_id)
  const [loaded, setLoaded] = useState<{ id: string; details: ConsentDetails | null; error: string | null } | null>(null)
  const [decisionError, setDecisionError] = useState<{ id: string; message: string } | null>(null)
  const [deciding, setDeciding] = useState<'approve' | 'deny' | null>(null)
  const current = loaded?.id === authorizationId ? loaded : null
  const details = current?.details ?? null
  const error = (decisionError?.id === authorizationId ? decisionError.message : null) ?? current?.error ?? null
  const loading = Boolean(!initializing && session && authorizationId && !current)

  useEffect(() => {
    if (authorizationId) void clearOAuthConsent()
  }, [authorizationId])

  useEffect(() => {
    if (initializing || !session || !authorizationId) return
    let cancelled = false
    const id = authorizationId
    void supabase.auth.oauth
      .getAuthorizationDetails(id)
      .then(({ data, error: detailsError }) => {
        if (cancelled) return
        if (detailsError || !data) {
          setLoaded({
            id,
            details: null,
            error:
              detailsError?.message ?? 'This connection request is no longer valid. Start again from the assistant.',
          })
          return
        }
        if (!('authorization_id' in data)) {
          followRedirect(data.redirect_url)
          return
        }
        setLoaded({
          id,
          error: null,
          details: {
            authorizationId: data.authorization_id,
            clientName: data.client.name || 'An assistant',
            logoUri: data.client.logo_uri,
            redirectHost: hostOf(data.redirect_uri),
            scopes: splitScopes(data.scope),
          },
        })
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setLoaded({
          id,
          details: null,
          error: caught instanceof Error ? caught.message : 'Trove could not load this connection request.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [authorizationId, initializing, session])

  async function onSignIn() {
    if (!authorizationId) return
    await rememberOAuthConsent(authorizationId)
    nav.push('SignIn')
  }

  async function onDecide(decision: 'approve' | 'deny') {
    if (!details) return
    setDeciding(decision)
    setDecisionError(null)
    const call =
      decision === 'approve'
        ? supabase.auth.oauth.approveAuthorization(details.authorizationId, { skipBrowserRedirect: true })
        : supabase.auth.oauth.denyAuthorization(details.authorizationId, { skipBrowserRedirect: true })
    const { data, error: callError } = await call
    if (callError || !data?.redirect_url) {
      setDeciding(null)
      setDecisionError({
        id: details.authorizationId,
        message: callError?.message ?? 'Trove could not finish that choice. Try again.',
      })
      return
    }
    followRedirect(data.redirect_url)
  }

  return (
    <Screen padded edges={['top', 'bottom']}>
      <View
        layout={{ flex: 1, gap: spacing.lg, maxWidth: 440, width: '100%', alignSelf: 'center', paddingTop: spacing.xl }}
      >
        <Text variant="screenTitle">Connect an assistant</Text>
        {!authorizationId ? (
          <Text color={colors.inkSoft}>
            This link is missing its authorization id. Start the connection again from the assistant.
          </Text>
        ) : null}
        {authorizationId && !initializing && !session ? (
          <View layout={{ gap: spacing.md, padding: spacing.lg }} style={{ background: colors.surface, cornerRadius: radii.card }}>
            <Text color={colors.inkSoft}>
              Sign in to Trove to choose whether this assistant can use your circles.
            </Text>
            <Button label="Sign in" onPress={() => void onSignIn()} />
          </View>
        ) : null}
        {loading || initializing ? (
          <View layout={{ alignItems: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : null}
        {error ? <Text color={colors.priorityHigh}>{error}</Text> : null}
        {details ? (
          <View layout={{ gap: spacing.md, padding: spacing.lg }} style={{ background: colors.surface, cornerRadius: radii.card }}>
            {details.logoUri ? (
              <RemoteImage
                uri={details.logoUri}
                resizeMode="contain"
                layout={{ width: 48, height: 48, overflow: 'hidden' }}
                style={{ cornerRadius: radii.sm }}
              />
            ) : null}
            <Text variant="cardTitle">{details.clientName}</Text>
            <Text color={colors.inkSoft}>
              wants to use Trove as you. It can see and change the circles and tasks you can. It cannot see a circle you have not joined.
            </Text>
            {details.scopes.length > 0 ? (
              <View layout={{ gap: spacing.xs }}>
                {details.scopes.map((scope) => (
                  <Text key={scope}>{describeScope(scope)}</Text>
                ))}
              </View>
            ) : null}
            <Text variant="meta" color={colors.inkFaint}>
              {details.redirectHost
                ? `If you allow this, you go back to ${details.redirectHost}.`
                : 'If you allow this, you go back to the assistant.'}{' '}
              You can disconnect it later under Account, then Connect an AI assistant.
            </Text>
            <Button
              label="Allow"
              onPress={() => void onDecide('approve')}
              loading={deciding === 'approve'}
              disabled={deciding !== null}
            />
            <Button
              label="Don't allow"
              variant="secondary"
              onPress={() => void onDecide('deny')}
              loading={deciding === 'deny'}
              disabled={deciding !== null}
            />
          </View>
        ) : null}
      </View>
    </Screen>
  )
}

function firstParam(value: string | undefined): string {
  return value?.trim() ?? ''
}

function hostOf(uri: string): string {
  try {
    return new URL(uri).host
  } catch {
    return ''
  }
}

function followRedirect(url: string) {
  void openURL(url)
}
