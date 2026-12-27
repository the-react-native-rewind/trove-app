// Ported from src/app/account.tsx.
//
// Changed for NitroUI:
// - The display name used to save when the field lost focus. NitroUI inputs
//   report no blur, so a "Save" action appears inside the field while the
//   name differs from the saved one. The return key saves too.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useDayEndsHour } from '@/data/dayEnd'
import { billingAvailable, openManageSubscriptions, PRO_TRIAL_DAYS, usePro } from '@/data/pro'
import { pickAvatarImage, useProfile, useUpdateProfile, useUploadAvatar } from '@/data/profile'
import { EveningStartStepper, Stepper } from '@/features/planner/Stepper'
import { useGoogleCalendar } from '@/hooks/useGoogleCalendar'
import { alertDialog, confirmDialog } from '@/lib/dialog'
import { cleanFocusMinutes, FOCUS_MINUTES_MAX, FOCUS_MINUTES_MIN, FOCUS_MINUTES_STEP } from '@/lib/focus'
import { supabase } from '@/lib/supabase'
import { DAY_ENDS_MAX, dayEndsLabel } from '@/lib/today'
import { useNav } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Sheet } from '@/ui/Sheet'
import { Spinner } from '@/ui/Spinner'
import { Switch } from '@/ui/Switch'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function Account() {
  const colors = useColors()
  const nav = useNav()
  const { session, signOut, userId } = useAuth()
  const { data: profile } = useProfile()
  const focusMinutes = cleanFocusMinutes(profile?.focus_minutes)
  const [dayEndsHour, setDayEndsHour] = useDayEndsHour()
  const updateProfile = useUpdateProfile()
  const uploadAvatar = useUploadAvatar()
  const { isPro } = usePro()
  const googleCalendar = useGoogleCalendar()

  const profileName = profile?.display_name ?? ''
  const [name, setName] = useState(profileName)
  const [seenName, setSeenName] = useState(profileName)
  const [saved, setSaved] = useState(false)
  const [deleting, setDeleting] = useState(false)
  if (profileName !== seenName) {
    setSeenName(profileName)
    setName(profileName)
  }

  const nameChanged = name.trim() !== '' && name.trim() !== profileName.trim()

  async function onSaveName() {
    if (!name.trim() || name === profile?.display_name) return
    await updateProfile.mutateAsync({ display_name: name })
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  async function onChangePhoto() {
    try {
      const uri = await pickAvatarImage()
      if (!uri) return
      await uploadAvatar.mutateAsync(uri)
    } catch (e) {
      alertDialog('Upload failed', e instanceof Error ? e.message : 'Please try again.')
    }
  }

  async function onDeleteAccount() {
    const confirmed = await confirmDialog({
      title: 'Delete your account?',
      message:
        'Your personal circle goes with you. Circles you own are handed to another member, or deleted if you are the only person in them. This cannot be undone.',
      confirmLabel: 'Delete account',
      cancelLabel: 'Keep account',
      destructive: true,
    })
    if (!confirmed) return
    setDeleting(true)
    const { error } = await supabase.functions.invoke('delete-account')
    if (error) {
      setDeleting(false)
      alertDialog('Could not delete account', error.message)
      return
    }
    await signOut()
  }

  const uploading = uploadAvatar.isPending

  return (
    <Sheet title="Account">
      <View layout={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md }}>
        <Pressable
          onPress={() => void onChangePhoto()}
          disabled={uploading}
          layout={{ alignItems: 'center', gap: spacing.xs }}
        >
          <View>
            <Avatar name={name || profile?.display_name} uri={profile?.avatar_url} size={72} />
            {uploading ? (
              <View
                layout={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                style={{ background: 'rgba(43, 38, 32, 0.35)', cornerRadius: radii.pill }}
              >
                <Spinner color={colors.onMedia} />
              </View>
            ) : null}
          </View>
          <Text variant="meta" color={colors.brand}>
            {uploading ? 'Uploading…' : 'Change photo'}
          </Text>
        </Pressable>
        <Text variant="meta" color={colors.inkFaint}>
          {session?.user.email}
        </Text>
      </View>

      <TextField
        label="Display name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="done"
        onSubmitEditing={() => {
          if (nameChanged) void onSaveName()
        }}
        helper={saved ? 'Saved' : 'This is how your people see you.'}
        rightElement={
          nameChanged ? (
            <Pressable
              onPress={() => void onSaveName()}
              disabled={updateProfile.isPending}
              layout={{ height: 36, justifyContent: 'center', paddingLeft: spacing.sm }}
            >
              <Text variant="bodyMedium" color={colors.brand}>
                Save
              </Text>
            </Pressable>
          ) : null
        }
      />

      <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
        <Text variant="sectionHeading">{isPro ? 'Trove Pro' : 'Upgrade to Trove Pro'}</Text>
        <Text color={colors.inkSoft}>
          {isPro
            ? 'You’re on Trove Pro — every circle, Insights, a full Today and agents. The people you invite never pay.'
            : 'Unlock every circle, Insights, a full Today and agents. Only you pay — inviting people is always free.'}
        </Text>
        {isPro ? (
          billingAvailable ? (
            <Button label="Manage subscription" variant="secondary" onPress={() => void openManageSubscriptions()} />
          ) : (
            <Text variant="meta" color={colors.inkFaint}>
              Manage or cancel it from Account in the Trove iPhone app, or in your Apple ID settings.
            </Text>
          )
        ) : (
          <Button
            label={billingAvailable ? `Start my ${PRO_TRIAL_DAYS} days free` : 'See Trove Pro'}
            onPress={() => nav.push('Paywall')}
          />
        )}
      </View>

      <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
        <Text variant="sectionHeading">Planner</Text>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Evening routine starts at</Text>
            <Text variant="meta" color={colors.inkFaint}>
              Your evening routine opens on Today from this time.
            </Text>
          </View>
          <EveningStartStepper
            value={profile?.evening_starts_at}
            onChange={(next) => updateProfile.mutate({ evening_starts_at: next })}
          />
        </View>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Day ends at</Text>
            <Text variant="meta" color={colors.inkFaint}>
              Working past midnight? Until this time, Planner still shows the day before.
            </Text>
          </View>
          <Stepper
            label={dayEndsLabel(dayEndsHour)}
            canLess={dayEndsHour > 0}
            canMore={dayEndsHour < DAY_ENDS_MAX}
            onLess={() => setDayEndsHour(dayEndsHour - 1)}
            onMore={() => setDayEndsHour(dayEndsHour + 1)}
          />
        </View>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Focus session length</Text>
            <Text variant="meta" color={colors.inkFaint}>
              One circle is one finished session. A session already running keeps its length.
            </Text>
          </View>
          <Stepper
            label={`${focusMinutes} min`}
            canLess={focusMinutes > FOCUS_MINUTES_MIN}
            canMore={focusMinutes < FOCUS_MINUTES_MAX}
            onLess={() => updateProfile.mutate({ focus_minutes: focusMinutes - FOCUS_MINUTES_STEP })}
            onMore={() => updateProfile.mutate({ focus_minutes: focusMinutes + FOCUS_MINUTES_STEP })}
          />
        </View>
        <Pressable
          onPress={() => nav.push('Calendars')}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
        >
          <View layout={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Calendars</Text>
            <Text variant="meta" color={colors.inkFaint}>
              {googleCalendar.accounts.length > 0
                ? `Google Calendar · ${googleCalendar.accounts.map((account) => account.email).join(', ')}`
                : 'Show meetings from Google Calendar in Planner.'}
            </Text>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.inkFaint} />
        </Pressable>
      </View>

      <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
        <Text variant="sectionHeading">Beta features</Text>
        <Text color={colors.inkSoft}>
          Early features show up here first. They work, but they may still move around.
        </Text>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View layout={{ flex: 1, gap: 2 }}>
            <Text variant="bodyMedium">Goals</Text>
            <Text variant="meta" color={colors.inkFaint}>
              A short list of results you are working towards, tied to the projects that serve them. Adds Goals to the
              sidebar.
            </Text>
          </View>
          <Switch
            value={profile?.goals_enabled === true}
            onValueChange={(next) => updateProfile.mutate({ goals_enabled: next })}
          />
        </View>
      </View>

      <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
        <Text variant="sectionHeading">Connect an AI assistant</Text>
        <Text color={colors.inkSoft}>
          Approve an assistant when it asks to sign in, or create a personal token, so Claude, Cursor, or ChatGPT can work with your circles and tasks.
        </Text>
        <Button label="API tokens" variant="secondary" onPress={() => nav.push('Connect')} />
      </View>

      <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
        <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
        <Button label="Delete account" variant="danger" onPress={() => void onDeleteAccount()} loading={deleting} />
      </View>
    </Sheet>
  )
}
