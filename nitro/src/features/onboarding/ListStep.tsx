// Ported from src/components/onboarding/ListStep.tsx on the planner-best-day
// branch, on top of the NitroUI capture screen's box and list.
//
// Changed from the Expo version:
// - NitroUI inputs have no submit event. The box is a multi-line input, so
//   return arrives as a newline in the text, and that newline is taken as the
//   submit. The arrow button adds a line as before.
// - Lines are not dragged to reorder (the Expo list used a draggable list).
//   Remove and add again to change the order.
// - The fades as a step or a line appears are gone (no entering animations).
// - KeyboardAvoidingView becomes bottom padding from `useKeyboardInset`.

import { Keyboard, useKeyboardInset, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { useReducer, useState, type ReactNode } from 'react'

import { OnboardingScaffold } from '@/features/onboarding/OnboardingScaffold'
import { hapticLight } from '@/lib/haptics'
import { addLine, ONBOARDING_LINE_MAX, parseHabit, removeLine, summariseDays } from '@/lib/onboarding'
import { openURL } from '@/platform/linking'
import { colors, radii, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

export type ListStepProps = {
  step: number
  heading: string
  sub: string
  /** Opens in the browser from a small "Source" link under the sub. */
  sourceUrl?: string
  example: string
  chips?: readonly string[]
  lines: string[]
  onLines: (next: string[]) => void
  /** Leave out for no limit. */
  max?: number
  /** Shown in place of the box once the list is full. */
  fullNote?: string
  /** Routines show the days read out of the text. */
  showDays?: boolean
  /** A greyed row that always ends the list. */
  fixedLast?: { title: string; caption: string }
  /** Anything under the list, like the evening start. */
  extra?: ReactNode
  busy?: boolean
  onBack: () => void
  onContinue: (lines: string[]) => void
  onSkip: () => void
}

/** Heading text shared by the onboarding steps. */
export function StepHeading({ children }: { children: string }) {
  return (
    <Text font="Fraunces_600SemiBold" size={30} lineHeight={37}>
      {children}
    </Text>
  )
}

export function SourceLink({ url }: { url: string }) {
  return (
    <Pressable
      onPress={() => void openURL(url).catch(() => {})}
      layout={{ alignSelf: 'flex-start', paddingVertical: spacing.xs }}
    >
      <Text variant="meta" color={colors.brand}>
        Source
      </Text>
    </Pressable>
  )
}

/**
 * One list, typed or tapped in: type a thing, press return, repeat. The order
 * typed is the order of the routine.
 */
export function ListStep(props: ListStepProps) {
  const { lines, onLines, chips = [], showDays } = props
  const max = props.max ?? Number.POSITIVE_INFINITY
  const [text, setText] = useState('')
  const [, resyncBox] = useReducer((count: number) => count + 1, 0)
  const keyboard = useKeyboardInset()
  const insets = useSafeAreaInsets()
  const keyboardUp = keyboard > 0

  const full = lines.length >= max
  const pending = text.trim().length > 0
  const openChips = chips.filter((chip) => !lines.some((line) => line.toLowerCase() === chip.toLowerCase()))

  function add(raw: string) {
    if (full) return
    const next = addLine(lines, raw)
    if (next !== lines) {
      hapticLight()
      onLines(next)
    }
  }

  function submitLine(raw: string = text) {
    if (!raw.trim()) {
      void Keyboard.dismiss()
      return
    }
    add(raw)
    setText('')
  }

  function onChangeBox(next: string) {
    if (next.includes('\n')) {
      submitLine(next.replace(/\n+/g, ' '))
      resyncBox()
      return
    }
    setText(next.slice(0, ONBOARDING_LINE_MAX))
    if (next.length > ONBOARDING_LINE_MAX) resyncBox()
  }

  function remove(line: string) {
    hapticLight()
    onLines(removeLine(lines, line))
  }

  function onContinue() {
    // Whatever is still in the box counts.
    const next = full ? lines : addLine(lines, text)
    if (next !== lines) onLines(next)
    setText('')
    void Keyboard.dismiss()
    props.onContinue(next)
  }

  return (
    <View
      layout={{ flex: 1, paddingBottom: keyboardUp ? keyboard + insets.bottom : 0 }}
      style={{ background: colors.paper }}
    >
      <OnboardingScaffold
        step={props.step}
        align="top"
        onBack={() => {
          setText('')
          props.onBack()
        }}
        footer={
          keyboardUp ? undefined : (
            <View layout={{ gap: spacing.xs }}>
              <Button label="Continue" onPress={onContinue} disabled={props.busy} />
              <Pressable
                onPress={props.onSkip}
                disabled={props.busy}
                layout={{ alignSelf: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
              >
                <Text variant="meta" color={colors.inkSoft}>
                  Skip setup
                </Text>
              </Pressable>
            </View>
          )
        }
      >
        <Scroll layout={{ flex: 1 }} contentLayout={{ paddingTop: spacing.sm, paddingBottom: spacing.md }}>
          <StepHeading>{props.heading}</StepHeading>
          <Text color={colors.inkSoft} layout={{ marginTop: spacing.sm }}>
            {props.sub}
          </Text>
          {props.sourceUrl ? <SourceLink url={props.sourceUrl} /> : null}

          {openChips.length > 0 && !full ? (
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
              {openChips.map((chip) => (
                <Pressable
                  key={chip}
                  onPress={() => add(chip)}
                  layout={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                    minHeight: 40,
                    paddingLeft: spacing.md,
                    paddingRight: spacing.lg,
                    borderWidth: 1,
                  }}
                  style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.pill }}
                >
                  <Icon name="add" size={18} color={colors.inkSoft} />
                  <Text variant="bodyMedium">{chip}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View layout={{ marginTop: spacing.lg }}>
            {lines.map((line) => {
              const habit = showDays ? parseHabit(line) : null
              const cadence =
                habit && habit.days.length > 0 && habit.days.length < 7 ? summariseDays(habit.days) : null
              return (
                <View key={line}>
                  <View layout={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View layout={{ flex: 1, paddingVertical: spacing.sm, gap: 2 }}>
                      <Text>{habit ? habit.text : line}</Text>
                      {cadence ? (
                        <Text variant="meta" color={colors.inkFaint}>
                          {cadence}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => remove(line)}
                      layout={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Icon name="close" size={18} color={colors.inkFaint} />
                    </Pressable>
                  </View>
                  <Divider />
                </View>
              )
            })}
            {props.fixedLast ? (
              <View layout={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm }}>
                <Icon name="star-outline" size={18} color={colors.inkFaint} />
                <View layout={{ flex: 1, gap: 2 }}>
                  <Text color={colors.inkFaint}>{props.fixedLast.title}</Text>
                  <Text variant="meta" color={colors.inkFaint}>
                    {props.fixedLast.caption}
                  </Text>
                </View>
              </View>
            ) : null}
            {props.extra ? <View layout={{ marginTop: spacing.lg }}>{props.extra}</View> : null}
          </View>
        </Scroll>

        {full ? (
          props.fullNote ? (
            <Text variant="meta" color={colors.inkSoft} layout={{ paddingVertical: spacing.md }}>
              {props.fullNote}
            </Text>
          ) : null
        ) : (
          <View
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              borderWidth: 1,
              paddingLeft: spacing.lg,
              paddingRight: spacing.sm,
            }}
            style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
          >
            <Input
              value={text}
              onChangeText={onChangeBox}
              placeholder={lines.length === 0 ? `e.g. ${props.example}` : 'Add another'}
              multiline
              layout={{ flex: 1, height: 50, paddingVertical: spacing.md + 2 }}
            />
            <Pressable
              onPress={() => submitLine()}
              disabled={!pending}
              layout={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
              style={{ background: pending ? colors.brand : colors.hairline, cornerRadius: 16 }}
            >
              <Icon name="arrow-up" size={18} color={colors.onBrand} />
            </Pressable>
          </View>
        )}
        {keyboardUp ? (
          <View
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
              paddingHorizontal: spacing.xs,
            }}
          >
            <Text variant="meta" color={colors.inkFaint} layout={{ flex: 1 }}>
              Press return after each one.
            </Text>
            <Text variant="meta" color={colors.brand} onPress={() => void Keyboard.dismiss()}>
              Done
            </Text>
          </View>
        ) : null}
      </OnboardingScaffold>
    </View>
  )
}
