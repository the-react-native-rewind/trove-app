import { Image, useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import hills from '@/assets/images/auth-hills.png'
import { useIsWide } from '@/hooks/useIsWide'
import { supabase } from '@/lib/supabase'
import { useNav } from '@/nav/navigation'
import { createURL } from '@/platform/linking'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Divider } from '@/ui/Divider'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Screen } from '@/ui/Screen'
import { Scroll } from '@/ui/Scroll'
import { cardShadow } from '@/ui/shadows'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'people-outline',
    title: 'Work together',
    body: 'Create a circle and get everyone on the same page.',
  },
  {
    icon: 'checkmark-circle-outline',
    title: 'Stay organised',
    body: 'Tasks, lists and due dates that actually make sense.',
  },
  {
    icon: 'leaf-outline',
    title: 'Built for real life',
    body: 'Simple, beautiful and made to be used every day.',
  },
]

/** Desktop: the branding panel left of the sign-in card. */
function BrandPanel() {
  const colors = useColors()
  return (
    <View layout={{ width: '40%', justifyContent: 'space-between', overflow: 'hidden' }} style={{ background: colors.paper }}>
      <View layout={{ padding: spacing.xxl * 1.5, paddingBottom: 0 }}>
        <Text font="Fraunces_700Bold" size={44} lineHeight={54} color={colors.brandDeep}>
          Trove
        </Text>
        <Text color={colors.inkSoft} layout={{ marginTop: spacing.xs }}>
          Shared task boards for real life.
        </Text>

        <View layout={{ marginTop: spacing.xxl, gap: spacing.xl }}>
          {FEATURES.map((f) => (
            <View key={f.title} layout={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
              <View
                layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                style={{ background: colors.brandSoft, cornerRadius: 22 }}
              >
                <Icon name={f.icon} size={20} color={colors.brandDeep} />
              </View>
              <View layout={{ flex: 1, gap: 2, maxWidth: 280 }}>
                <Text variant="bodyMedium">{f.title}</Text>
                <Text variant="meta" color={colors.inkSoft}>
                  {f.body}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      {/* Drawn at its own aspect ratio, so cover crops nothing. */}
      <Image image={hills} resizeMode="cover" layout={{ width: '100%', aspectRatio: 1000 / 640 }} />
    </View>
  )
}

export function SignIn() {
  const colors = useColors()
  const nav = useNav()
  const keyboard = useKeyboardInset()
  const isWide = useIsWide()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // NitroUI inputs cannot turn off auto-capitalisation, so a capital typed by
  // the keyboard is folded here.
  const address = email.trim().toLowerCase()

  async function onSignIn() {
    setError(null)
    if (!address || !password) {
      setError('Enter your email and password to continue.')
      return
    }
    setLoading(true)
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: address, password })
    setLoading(false)
    if (signInError) {
      setError('That email and password do not match. Try again.')
      return
    }
    // The auth guard in nav/RootNavigator sees the new session and moves on
    // from here, to a pending invite or consent screen if there is one.
  }

  async function onForgotPassword() {
    if (!address) {
      setError('Enter your email first, then tap reset.')
      return
    }
    setNotice(null)
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: createURL('/reset-password'),
    })
    if (resetError) {
      setError('We could not send a reset link. Check the email and try again.')
      return
    }
    setNotice('Check your email. We sent a link to reset your password.')
  }

  // Wide windows (iPad, Mac): the branding panel on the left and the form in a
  // centred card on the right. Phones: the form on its own.
  return (
    <Screen layout={isWide ? { flexDirection: 'row' } : undefined}>
      {isWide ? <BrandPanel /> : null}
      {isWide ? <Divider vertical /> : null}
      <Scroll
        layout={isWide ? { flex: 1 } : undefined}
        style={isWide ? { background: colors.surfaceAlt } : undefined}
        contentLayout={
          isWide
            ? {
                flexGrow: 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.xl,
                paddingBottom: spacing.xl + keyboard,
                gap: spacing.lg,
              }
            : {
                flexGrow: 1,
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.xxl * 1.5,
                paddingBottom: spacing.xl + keyboard,
              }
        }
      >
        {isWide ? null : (
          <View layout={{ marginBottom: spacing.xxl }}>
            <Text font="Fraunces_700Bold" size={44} lineHeight={54} color={colors.brandDeep}>
              Trove
            </Text>
            <Text color={colors.inkSoft} layout={{ marginTop: spacing.xs }}>
              Shared task boards for real life.
            </Text>
          </View>
        )}

        <View
          layout={
            isWide
              ? { width: '100%', maxWidth: 460, padding: spacing.xxl, borderWidth: 1, gap: spacing.lg }
              : { gap: spacing.lg }
          }
          style={
            isWide
              ? { background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.lg, boxShadow: cardShadow }
              : undefined
          }
        >
          {isWide ? (
            // With the gap below, xl under the subtitle, as in the Expo card.
            <View layout={{ marginBottom: spacing.xl - spacing.lg }}>
              <Text variant="screenTitle" center layout={{ marginBottom: spacing.xs }}>
                Welcome back
              </Text>
              <Text color={colors.inkSoft} center>
                Sign in to your Trove account
              </Text>
            </View>
          ) : null}
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoComplete="email"
            returnKeyType="next"
            blurOnSubmit={false}
          />
          <TextField
            // Secure and plain fields are different native inputs.
            key={showPassword ? 'plain' : 'secure'}
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            secure={!showPassword}
            autoComplete="password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void onSignIn()}
            leftIcon="lock-closed-outline"
            rightElement={
              <Pressable
                onPress={() => setShowPassword((shown) => !shown)}
                layout={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.inkFaint} />
              </Pressable>
            }
          />

          {error ? (
            <Text variant="meta" color={colors.priorityHigh}>
              {error}
            </Text>
          ) : null}
          {notice ? (
            <Text variant="meta" color={colors.brandDeep}>
              {notice}
            </Text>
          ) : null}

          <Button label="Sign in" onPress={() => void onSignIn()} loading={loading} />

          <View layout={{ alignItems: 'flex-end' }}>
            <Text variant="meta" color={colors.brand} onPress={() => void onForgotPassword()}>
              Forgot password?
            </Text>
          </View>
        </View>

        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            ...(isWide ? null : { marginTop: 'auto', paddingTop: spacing.xl }),
          }}
        >
          <Text color={colors.inkSoft}>New here? </Text>
          <Text variant="bodyMedium" color={colors.brand} onPress={() => nav.replace('SignUp')}>
            Create an account
          </Text>
        </View>
      </Scroll>
    </Screen>
  )
}
