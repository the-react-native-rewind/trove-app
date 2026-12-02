import { useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { hrefAfterSignIn } from '@/lib/pendingOAuth'
import { supabase } from '@/lib/supabase'
import { useNav } from '@/nav/navigation'
import { createURL } from '@/platform/linking'
import { colors, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Screen } from '@/ui/Screen'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function SignIn() {
  const nav = useNav()
  const keyboard = useKeyboardInset()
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
    const href = await hrefAfterSignIn()
    nav.reset('Home')
    if (href !== '/') nav.open(href)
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

  return (
    <Screen>
      <Scroll
        contentLayout={{
          flexGrow: 1,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xxl * 1.5,
          paddingBottom: spacing.xl + keyboard,
        }}
      >
        <View layout={{ marginBottom: spacing.xxl }}>
          <Text font="Fraunces_700Bold" size={44} lineHeight={54} color={colors.brandDeep}>
            Trove
          </Text>
          <Text color={colors.inkSoft} layout={{ marginTop: spacing.xs }}>
            Shared task boards for real life.
          </Text>
        </View>

        <View layout={{ gap: spacing.lg }}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            leftIcon="mail-outline"
          />
          <TextField
            // Secure and plain fields are different native inputs.
            key={showPassword ? 'plain' : 'secure'}
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            secure={!showPassword}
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
            marginTop: 'auto',
            paddingTop: spacing.xl,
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
