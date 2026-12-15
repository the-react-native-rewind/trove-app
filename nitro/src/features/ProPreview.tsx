// Ported from src/components/ProPreview.tsx.
//
// Changed for NitroUI:
// - The header is the kit's drawn `Header` rather than the native stack header
//   that `StandardHeader` configured.
// - The unlock card's border runs along its bottom edge too (NitroUI has no
//   per-side borders); that edge sits on the bottom of the screen.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'

import { billingAvailable, PRO_TRIAL_DAYS } from '@/data/pro'
import { useNav } from '@/nav/navigation'
import { radii, resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Header } from '@/ui/Header'
import { Icon } from '@/ui/Icon'
import { floatingShadow } from '@/ui/shadows'
import { Text } from '@/ui/Text'

const SAMPLE = [
  { name: 'Work', color: 'brand', rate: 0.86 },
  { name: 'Finca', color: 'moss', rate: 0.72 },
  { name: 'Home', color: 'terracotta', rate: 0.64 },
  { name: 'Newsletter', color: 'honey', rate: 0.5 },
]

/** A faded, non-interactive taste of Insights behind a Pro unlock card. */
export function ProPreview({
  title,
  body,
  screenTitle = 'Insights',
}: {
  title: string
  body: string
  /** The header title of the gated screen. */
  screenTitle?: string
}) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()

  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <Header title={screenTitle} />

      {/* The real thing, with sample numbers — faded and not tappable. */}
      <View
        isUserInteractionEnabled={false}
        layout={{ paddingHorizontal: spacing.xl, gap: spacing.md }}
        style={{ opacity: 0.4 }}
      >
        <View layout={{ gap: spacing.xs, marginTop: spacing.sm }}>
          <Text font="Fraunces_700Bold" size={64} lineHeight={70} color={colors.brand}>
            78%
          </Text>
          <Text color={colors.inkSoft}>You ticked off 32 of the 41 lines you wrote in the last 30 days.</Text>
        </View>
        <Text variant="sectionHeading" layout={{ marginTop: spacing.lg }}>
          Where you finish
        </Text>
        {SAMPLE.map((row) => {
          const percent = Math.round(row.rate * 100)
          return (
            <View key={row.name} layout={{ gap: spacing.xs }}>
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  layout={{ width: 12, height: 12 }}
                  style={{ background: resolveAccent(row.color), cornerRadius: 6 }}
                />
                <Text variant="cardTitle">{row.name}</Text>
                <View layout={{ flex: 1 }} />
                <Text variant="meta" color={colors.inkFaint}>
                  {percent}%
                </Text>
              </View>
              <View layout={{ height: 8, overflow: 'hidden' }} style={{ background: colors.surfaceAlt, cornerRadius: 4 }}>
                <View
                  layout={{ height: 8, width: `${percent}%` }}
                  style={{ background: resolveAccent(row.color), cornerRadius: 4 }}
                />
              </View>
            </View>
          )
        })}
      </View>

      {/* Fade the preview into the unlock card. */}
      <View
        isUserInteractionEnabled={false}
        layout={{ position: 'absolute', left: 0, right: 0, top: '42%', bottom: 0 }}
        style={{ background: colors.paper, opacity: 0.86 }}
      />

      <View
        layout={{
          position: 'absolute',
          left: spacing.lg,
          right: spacing.lg,
          bottom: 0,
          alignItems: 'center',
          gap: spacing.sm,
          borderWidth: 1,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xl,
          paddingBottom: insets.bottom + spacing.lg,
        }}
        style={{
          background: colors.surface,
          borderColor: colors.hairline,
          cornerRadius: radii.lg,
          maskedCorners: ['topLeft', 'topRight'],
          boxShadow: floatingShadow,
        }}
      >
        <View
          layout={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}
          style={{ background: colors.brandSoft, cornerRadius: 26 }}
        >
          <Icon name="lock-closed" size={18} color={colors.brand} />
        </View>
        <Text variant="label" color={colors.brand}>
          Trove Pro
        </Text>
        <Text font="Fraunces_600SemiBold" size={24} lineHeight={30} center>
          {title}
        </Text>
        <Text color={colors.inkSoft} center layout={{ maxWidth: 320, marginBottom: spacing.sm }}>
          {body}
        </Text>
        <Button
          label={billingAvailable ? `Start my ${PRO_TRIAL_DAYS} days free` : 'See Trove Pro'}
          onPress={() => nav.push('Paywall')}
        />
      </View>
    </View>
  )
}
