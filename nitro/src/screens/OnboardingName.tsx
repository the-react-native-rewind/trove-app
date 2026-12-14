// Changed from the Expo version:
// - Return on the keyboard no longer continues. NitroUI inputs have no submit
//   event or return-key type, so the Continue button is the only way forward.
// - The name field draws in the system font at 17 points and does not ask for
//   word capitalisation; NitroUI inputs take neither a font nor a keyboard
//   setting.
// - KeyboardAvoidingView becomes bottom padding from `useKeyboardInset`.
// - Leaving through the back arrow also clears the onboarding draft. The draft
//   used to go when the onboarding group unmounted; it now outlives the flow.

import { useKeyboardInset, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useProfile, useUpdateProfile } from '@/data/profile'
import { useOnboardingDraft, useStepViewed } from '@/features/onboarding/draft'
import { track } from '@/lib/analytics'
import { OnboardingScaffold } from '@/features/onboarding/OnboardingScaffold'
import { hapticMedium } from '@/lib/haptics'
import { supabase } from '@/lib/supabase'
import { useNav } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { colors, radii, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Input'
import { Text } from '@/ui/Text'

export function OnboardingName() {
  const nav = useNav()
  const keyboard = useKeyboardInset()
  const { session, signOut } = useAuth()
  const { data: profile } = useProfile()
  const updateProfile = useUpdateProfile()
  const draft = useOnboardingDraft()
  useStepViewed('name')

  const [name, setName] = useState(draft.name || profile?.display_name || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onContinue() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Pop your first name in so Trove knows what to call you.')
      return
    }
    setError(null)
    setBusy(true)
    hapticMedium()
    try {
      if (session) {
        // Already signed in (e.g. came in via email sign-up) — just save the name.
        await updateProfile.mutateAsync({ display_name: trimmed })
      } else {
        const { error: signInError } = await supabase.auth.signInAnonymously({
          options: { data: { display_name: trimmed } },
        })
        if (signInError) throw signInError
      }
      draft.setName(trimmed)
      track('onboarding_step_completed', { step: 'name', items_count: 1, chips_used: 0, skipped: false })
      nav.push('OnboardingMorningWhy')
    } catch {
      setError('Something went wrong starting you off. Please try again.')
    } finally {
      // This screen stays underneath the next one, so it must be usable again
      // when the person comes back to it.
      setBusy(false)
    }
  }

  // Leaving onboarding means leaving the account it started: sign out, then
  // show the welcome page again.
  async function onExit() {
    if (busy) return
    setBusy(true)
    try {
      if (session) await signOut()
    } finally {
      draft.reset()
      // Go back to the welcome page when it is underneath, so it slides the way
      // a back arrow should. Opened straight into onboarding, there is nothing
      // underneath, so put the welcome page in its place.
      if (nav.canGoBack()) nav.back()
      else nav.replace('Welcome')
      setBusy(false)
    }
  }

  return (
    <View layout={{ flex: 1, paddingBottom: keyboard }} style={{ background: colors.paper }}>
      <OnboardingScaffold
        step={1}
        onBack={() => void onExit()}
        footer={<Button label="Continue" onPress={() => void onContinue()} loading={busy} haptic="none" />}
      >
        <Text font="Fraunces_600SemiBold" size={32} lineHeight={39}>
          First, what should we call you?
        </Text>
        <View
          layout={{ marginTop: spacing.xl, borderWidth: 1, paddingHorizontal: spacing.lg }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
        >
          <Input
            value={name}
            onChangeText={setName}
            placeholder="Your first name"
            autoFocus
            layout={{ height: 52 }}
          />
        </View>
        {error ? (
          <Text variant="meta" color={colors.priorityHigh} layout={{ marginTop: spacing.md }}>
            {error}
          </Text>
        ) : null}
      </OnboardingScaffold>
    </View>
  )
}
