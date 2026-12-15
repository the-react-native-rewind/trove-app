// Ported from src/app/reset-password.tsx.
//
// Changed for NitroUI:
// - The centred form is padded by the keyboard height so the field and the
//   save button stay above it (Android resized the window for the Expo app).

import { useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { supabase } from '@/lib/supabase'
import { useNav } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Screen } from '@/ui/Screen'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function ResetPassword() {
  const colors = useColors()
  const nav = useNav()
  const keyboard = useKeyboardInset()
  const { session, clearRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSave() {
    setError(null)
    if (password.length < 6) {
      setError('Use a password of at least 6 characters.')
      return
    }
    setLoading(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    clearRecovery()
    nav.home()
  }

  if (!session) {
    return (
      <Screen padded>
        <View
          layout={{ flex: 1, justifyContent: 'center', gap: spacing.lg, maxWidth: 420, width: '100%', alignSelf: 'center' }}
        >
          <Text font="Fraunces_700Bold" size={40} lineHeight={48} color={colors.brandDeep}>
            Trove
          </Text>
          <Text variant="sectionHeading">Reset link expired</Text>
          <Text color={colors.inkSoft}>
            Open the link from your email again, or request a new one from sign in.
          </Text>
          <Text
            variant="bodyMedium"
            color={colors.brand}
            onPress={() => nav.replace('SignIn')}
            layout={{ alignSelf: 'flex-start' }}
          >
            Back to sign in
          </Text>
        </View>
      </Screen>
    )
  }

  return (
    <Screen padded>
      <View
        layout={{
          flex: 1,
          justifyContent: 'center',
          gap: spacing.lg,
          maxWidth: 420,
          width: '100%',
          alignSelf: 'center',
          paddingBottom: keyboard,
        }}
      >
        <Text font="Fraunces_700Bold" size={40} lineHeight={48} color={colors.brandDeep}>
          Trove
        </Text>
        <Text variant="sectionHeading">Choose a new password</Text>
        <TextField
          label="New password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 6 characters"
          secure
          autoComplete="new-password"
          returnKeyType="done"
          onSubmitEditing={() => void onSave()}
        />
        {error ? (
          <Text variant="meta" color={colors.priorityHigh}>
            {error}
          </Text>
        ) : null}
        <Button label="Save password" onPress={() => void onSave()} loading={loading} />
      </View>
    </Screen>
  )
}
