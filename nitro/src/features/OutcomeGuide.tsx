import { View } from 'nitro-ui-renderer'
import { useContext, useEffect, useLayoutEffect, useState } from 'react'

import { storage } from '@/platform/storage'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { SheetResizeContext } from '@/ui/sheetContext'
import { Text } from '@/ui/Text'

const USES_KEY = 'newAction.guideUses'
/** The guide is open for this many new actions, then folds behind a link. */
const OPEN_FOR_USES = 5

// Read once per launch, so the guide is drawn on its first frame when a step
// shows it again and the sheet measures it at full size.
let storedOpen: boolean | null = null

const EXAMPLES: { good: string; weak: string }[] = [
  { good: 'Filed the 2026 tax return', weak: 'Do taxes' },
  { good: 'Get passport renewed before the June trip', weak: 'Passport' },
  { good: 'Fixed the leaking kitchen tap', weak: 'Call plumber' },
  { good: 'Sold the old car for €3,000 or more', weak: 'Car stuff' },
]

/** One worked example: a tick for the shape to copy, a cross for the one to avoid. */
export function ExampleLine({ good, text }: { good: boolean; text: string }) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon
        name={good ? 'checkmark-circle' : 'close-circle-outline'}
        size={16}
        color={good ? colors.brand : colors.inkFaint}
      />
      <Text variant="body" color={good ? colors.ink : colors.inkFaint} layout={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  )
}

/** Counts a new action towards folding the guide away. */
export async function noteOutcomeGuideUse() {
  const uses = (Number((await storage.getItem(USES_KEY)) ?? '0') || 0) + 1
  await storage.setItem(USES_KEY, String(uses))
  storedOpen = uses < OPEN_FOR_USES
}

/**
 * How to write an action: as the finished result, one outcome each. Open
 * for the first few actions someone adds, then behind "How to write a good
 * action".
 */
export function OutcomeGuide() {
  const colors = useColors()
  const [open, setOpen] = useState<boolean | null>(storedOpen)
  const resized = useContext(SheetResizeContext)

  useEffect(() => {
    if (storedOpen !== null) return
    let live = true
    void storage.getItem(USES_KEY).then((value) => {
      storedOpen = (Number(value ?? '0') || 0) < OPEN_FOR_USES
      if (live) setOpen(storedOpen)
    })
    return () => {
      live = false
    }
  }, [])

  useLayoutEffect(() => {
    resized()
  }, [open, resized])

  if (open === null) return null

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs }}
      >
        <Icon name="bulb-outline" size={15} color={colors.inkSoft} />
        <Text variant="meta" color={colors.inkSoft}>
          How to write a good action
        </Text>
      </Pressable>
    )
  }

  return (
    <View
      layout={{ gap: spacing.md, padding: spacing.md }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.card }}
    >
      <View layout={{ gap: spacing.sm }}>
        <Text variant="bodyMedium">Write the finished result, and be specific.</Text>
        {EXAMPLES.map((example) => (
          <View key={example.good} layout={{ gap: 2 }}>
            <ExampleLine good text={example.good} />
            <ExampleLine good={false} text={example.weak} />
          </View>
        ))}
      </View>
      <View layout={{ gap: spacing.xs }}>
        <Text variant="bodyMedium">One result per action.</Text>
        <Text variant="meta" color={colors.inkSoft}>
          “Fixed the tap and painted the hall” is two actions. Big actions are fine: if one stalls, Trove will help you
          add the steps.
        </Text>
      </View>
    </View>
  )
}
