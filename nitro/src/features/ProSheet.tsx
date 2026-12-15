// Ported from src/components/ProSheet.tsx.
//
// Changed for NitroUI:
// - The Expo version was a compact card pinned to the bottom of a transparent
//   route, over its own dimmed backdrop, with fade and slide-in animations.
//   Here every route that shows it (ProSheet, and the gated Connect and
//   SpaceNew sheets) is presented by the platform as a native sheet sized to
//   this content, so this is only the content, on the paper background.
// - Dropped: the backdrop and tap-outside-to-close (the native sheet owns
//   dismissal; "Not now" still closes), the entering animations, the drawn
//   grabber and the floating shadow.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'

import { billingAvailable, PRO_TRIAL_DAYS } from '@/data/pro'
import { useNav } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { useFitSheetHeight } from '@/ui/Sheet'
import { Text } from '@/ui/Text'

/**
 * Compact sheet shown when a usage cap is hit mid-use (a third circle,
 * the sixteenth today item, …). Calm, not a wall — tapping goes to the paywall.
 */
export function ProSheet({ title, body }: { title: string; body: string }) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const dismiss = () => {
    // Fall back to home when there's no back stack (e.g. deep-linked or a dev
    // reload landed straight on this route), so the sheet is never a dead end.
    if (nav.canGoBack()) nav.back()
    else nav.home()
  }

  const paddingTop = spacing.md
  const paddingBottom = insets.bottom + spacing.lg
  const fitHeight = useFitSheetHeight(paddingTop + paddingBottom)

  return (
    <View
      layout={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl, paddingTop, paddingBottom }}
      style={{ background: colors.paper }}
    >
      <View ref={fitHeight.content} layout={{ alignItems: 'center', gap: spacing.sm }}>
        <View
          layout={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs }}
          style={{ background: colors.brandSoft, cornerRadius: 28 }}
        >
          <Icon name="lock-closed" size={20} color={colors.brand} />
        </View>
        <Text variant="label" color={colors.brand} layout={{ marginTop: spacing.xs }}>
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
          onPress={() => nav.replace('Paywall')}
          haptic="light"
        />
        <Pressable onPress={dismiss} layout={{ padding: spacing.sm, marginTop: spacing.xs }}>
          <Text variant="meta" color={colors.inkFaint}>
            Not now
          </Text>
        </Pressable>
      </View>
    </View>
  )
}
