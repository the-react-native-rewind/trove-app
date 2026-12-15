// Ported from src/app/(auth)/sign-up.tsx.
//
// Changed for NitroUI:
// - The email is also trimmed and lowercased before use.
// - KeyboardAvoidingView becomes keyboard padding on the scroll content.

import { useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { supabase } from '@/lib/supabase'
import { useNav } from '@/nav/navigation'
import { createURL } from '@/platform/linking'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Screen } from '@/ui/Screen'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function SignUp() {
  const colors = useColors()
  const nav = useNav()
  const keyboard = useKeyboardInset()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkEmail, setCheckEmail] = useState(false)

  // NitroUI inputs cannot turn off auto-capitalisation, so a capital typed by
  // the keyboard is folded here.
  const address = email.trim().toLowerCase()

  async function onSignUp() {
    setError(null)
    if (!name.trim()) {
      setError('Add your name so your people recognise you.')
      return
    }
    if (!address || password.length < 6) {
      setError('Use a valid email and a password of at least 6 characters.')
      return
    }
    setLoading(true)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: address,
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: createURL('/'),
      },
    })
    setLoading(false)

    if (signUpError) {
      setError(signUpError.message)
      return
    }
    // With a session, the auth guard in nav/RootNavigator moves on from here.
    if (!data.session) setCheckEmail(true)
  }

  if (checkEmail) {
    return (
      <Screen padded>
        <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
          <Text font="Fraunces_700Bold" size={44} lineHeight={54} color={colors.brandDeep}>
            Trove
          </Text>
          <Text variant="sectionHeading" layout={{ marginTop: spacing.lg }}>
            Confirm your email
          </Text>
          <Text color={colors.inkSoft} center>
            We sent a link to {address}. Open it to finish setting up, then sign in.
          </Text>
          <Button
            label="Back to sign in"
            variant="secondary"
            onPress={() => nav.replace('SignIn')}
            layout={{ marginTop: spacing.lg, alignSelf: 'stretch' }}
          />
        </View>
      </Screen>
    )
  }

  return (
    <Screen>
      <Scroll
        contentLayout={{
          flexGrow: 1,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xxl * 1.2,
          paddingBottom: spacing.xl + keyboard,
        }}
      >
        <View layout={{ marginBottom: spacing.xl }}>
          <Text font="Fraunces_700Bold" size={44} lineHeight={54} color={colors.brandDeep}>
            Trove
          </Text>
          <Text color={colors.inkSoft} layout={{ marginTop: spacing.xs }}>
            Get it out of your head and onto the shared list.
          </Text>
        </View>

        <View layout={{ gap: spacing.lg }}>
          <TextField
            label="Your name"
            value={name}
            onChangeText={setName}
            placeholder="Alex Rivera"
            autoCapitalize="words"
            autoComplete="name"
          />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            secure
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={() => void onSignUp()}
          />

          {error ? (
            <Text variant="meta" color={colors.priorityHigh}>
              {error}
            </Text>
          ) : null}

          <Button label="Create account" onPress={() => void onSignUp()} loading={loading} />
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
          <Text color={colors.inkSoft}>Already have an account? </Text>
          <Text variant="bodyMedium" color={colors.brand} onPress={() => nav.replace('SignIn')}>
            Sign in
          </Text>
        </View>
      </Scroll>
    </Screen>
  )
}
