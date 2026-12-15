// Ported from src/app/paywall.tsx.
//
// Changed for NitroUI:
// - The Restore, Terms and Privacy links had an 8-point hit slop. NitroUI has
//   none, so each link carries a little padding instead and the row's gap is
//   folded into it.
// - Billing goes through the app-local Billing module (RevenueCat). Where it
//   is unavailable (Android, or a build without the RevenueCat key) the screen
//   shows the "Get Trove Pro on iPhone" copy the Expo app shows on web.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import {
  billingAvailable,
  FREE_CIRCLES,
  FREE_TODAY_ITEMS,
  PRO_PLANS,
  PRO_TRIAL_DAYS,
  usePlanPrices,
  usePro,
  usePurchasePro,
  useRestorePro,
} from '@/data/pro'
import { alertDialog } from '@/lib/dialog'
import { hapticMedium } from '@/lib/haptics'
import { useNav } from '@/nav/navigation'
import { openURL } from '@/platform/linking'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

type Plan = 'annual' | 'monthly'

export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
export const PRIVACY_URL = 'https://troving.app/privacy'
const APP_STORE_URL = 'https://apps.apple.com/app/id6818141231'

// Only what Pro actually unlocks (see the gates in space-new, Insights,
// circle analytics, connect and TodayView).
const BENEFITS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'infinite',
    title: 'Every circle you need',
    body: `A circle for each project, business and part of your life. Free covers ${FREE_CIRCLES} plus Personal.`,
  },
  {
    icon: 'stats-chart',
    title: 'See where the week went',
    body: 'Insights on what’s getting done in each circle, and where it quietly slips.',
  },
  {
    icon: 'sunny-outline',
    title: 'A full Today',
    body: `As many things on a day as you need. Free holds ${FREE_TODAY_ITEMS}.`,
  },
  {
    icon: 'sparkles',
    title: 'Agents where they earn a place',
    body: 'Hand a line to Claude, ChatGPT or Cursor — after your people.',
  },
]

export function Paywall() {
  const colors = useColors()
  const nav = useNav()
  const { isPro } = usePro()
  const prices = usePlanPrices()
  const purchase = usePurchasePro()
  const restore = useRestorePro()
  const [plan, setPlan] = useState<Plan>('annual')

  function close() {
    if (nav.canGoBack()) nav.back()
    else nav.home()
  }

  async function subscribe() {
    if (!billingAvailable) {
      void openURL(APP_STORE_URL)
      return
    }
    hapticMedium()
    try {
      const outcome = await purchase.mutateAsync(plan)
      if (outcome.status === 'purchased') {
        Toast.show({ type: 'success', text1: 'Welcome to Trove Pro' })
        close()
      } else if (outcome.status === 'pending') {
        alertDialog('Almost there', 'The App Store is still confirming your purchase. Pro switches on as soon as it does.')
      }
    } catch (e) {
      alertDialog('That didn’t go through', e instanceof Error ? e.message : 'Please try again.')
    }
  }

  async function onRestore() {
    if (!billingAvailable) {
      alertDialog('Restore on iPhone', 'Open Trove on your iPhone and tap Restore there. Pro then works on every device you sign in to.')
      return
    }
    try {
      const active = await restore.mutateAsync()
      if (active) {
        Toast.show({ type: 'success', text1: 'Trove Pro restored' })
        close()
      } else {
        alertDialog('Nothing to restore', 'We couldn’t find a Trove Pro subscription on this Apple ID.')
      }
    } catch (e) {
      alertDialog('Restore didn’t work', e instanceof Error ? e.message : 'Please try again.')
    }
  }

  const price = prices[plan]
  const per = PRO_PLANS[plan].per

  if (isPro) {
    return (
      <Sheet title="Trove Pro" footer={<Button label="Done" onPress={close} />}>
        <Text font="Fraunces_600SemiBold" size={28} lineHeight={34}>
          You’re on Trove Pro.
        </Text>
        <Text color={colors.inkSoft}>
          Every circle, Insights and a full Today are yours. The people you invite never pay.
        </Text>
      </Sheet>
    )
  }

  return (
    <Sheet
      title="Trove Pro"
      footer={
        <View layout={{ gap: spacing.sm }}>
          <Button
            label={billingAvailable ? `Start my ${PRO_TRIAL_DAYS} days free` : 'Get Trove Pro on iPhone'}
            onPress={() => void subscribe()}
            loading={purchase.isPending}
            haptic="none"
          />
          <Text variant="meta" color={colors.inkFaint} center>
            {billingAvailable
              ? `${PRO_TRIAL_DAYS} days free, then ${price} / ${per}. Renews automatically until you cancel, at least 24 hours before the period ends, in your Apple ID settings.`
              : 'Trove Pro is bought in the Trove iPhone app, and unlocks here on the same account.'}
          </Text>
          <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <LegalLink
              label={restore.isPending ? 'Restoring…' : 'Restore'}
              onPress={() => void onRestore()}
              disabled={restore.isPending}
            />
            <Text variant="meta" color={colors.inkFaint}>
              ·
            </Text>
            <LegalLink label="Terms" onPress={() => void openURL(TERMS_URL)} />
            <Text variant="meta" color={colors.inkFaint}>
              ·
            </Text>
            <LegalLink label="Privacy" onPress={() => void openURL(PRIVACY_URL)} />
          </View>
        </View>
      }
    >
      <Text font="Fraunces_600SemiBold" size={28} lineHeight={34}>
        Run your whole life,{'\n'}not a corner of it.
      </Text>

      <View
        layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}
        style={{ background: colors.brandSoft, cornerRadius: radii.card }}
      >
        <Icon name="people-outline" size={18} color={colors.brandDeep} />
        <Text variant="bodyMedium" color={colors.brandDeep} layout={{ flex: 1 }}>
          Only you pay. Invite anyone into a circle — they never do.
        </Text>
      </View>

      <View layout={{ gap: spacing.lg }}>
        {BENEFITS.map((b) => (
          <View key={b.title} layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
            <View
              layout={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}
              style={{ background: colors.brandSoft, cornerRadius: 19 }}
            >
              <Icon name={b.icon} size={19} color={colors.brand} />
            </View>
            <View layout={{ flex: 1, gap: 2 }}>
              <Text variant="cardTitle" color={colors.ink}>
                {b.title}
              </Text>
              <Text variant="meta" color={colors.inkSoft}>
                {b.body}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View layout={{ flexDirection: 'row', gap: spacing.md }}>
        <PlanCard
          selected={plan === 'annual'}
          onPress={() => setPlan('annual')}
          label="Yearly"
          price={prices.annual}
          per="year"
          note={PRO_PLANS.annual.note}
        />
        <PlanCard
          selected={plan === 'monthly'}
          onPress={() => setPlan('monthly')}
          label="Monthly"
          price={prices.monthly}
          per="month"
        />
      </View>
      <View layout={{ height: spacing.xl }} />
    </Sheet>
  )
}

function LegalLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      layout={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.sm }}
    >
      <Text variant="meta" color={colors.inkSoft}>
        {label}
      </Text>
    </Pressable>
  )
}

function PlanCard({
  selected,
  onPress,
  label,
  price,
  per,
  note,
}: {
  selected: boolean
  onPress: () => void
  label: string
  price: string
  per: string
  note?: string
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={{ flex: 1, borderWidth: 1.5, padding: spacing.lg, gap: 2 }}
      style={{
        background: selected ? colors.brandSoft : colors.surface,
        borderColor: selected ? colors.brand : colors.hairline,
        cornerRadius: radii.card,
      }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="cardTitle" color={selected ? colors.brandDeep : colors.ink}>
          {label}
        </Text>
        <View
          layout={{ width: 22, height: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' }}
          style={{
            background: selected ? colors.brand : undefined,
            borderColor: selected ? colors.brand : colors.inkFaint,
            cornerRadius: 11,
          }}
        >
          {selected ? <Icon name="checkmark" size={13} color={colors.onBrand} /> : null}
        </View>
      </View>
      <Text font="Fraunces_600SemiBold" size={24} color={colors.ink} layout={{ marginTop: spacing.sm }}>
        {price}
      </Text>
      <Text variant="meta" color={colors.inkFaint}>
        per {per}
      </Text>
      {note ? (
        <View
          layout={{ marginTop: spacing.sm, alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2 }}
          style={{ background: colors.surface, cornerRadius: radii.pill }}
        >
          <Text variant="meta" color={colors.brandDeep}>
            {note}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}
