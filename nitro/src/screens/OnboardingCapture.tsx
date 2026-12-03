// Changed from the Expo version:
// - NitroUI inputs have no submit event. The box is a multi-line input, so
//   return arrives as a newline in the text, and that newline is taken as the
//   submit. The arrow button adds a line as before.
// - The list no longer scrolls to follow new lines: NitroUI's scroll view has
//   no `scrollTo` and reports no content size. A long list is scrolled by hand.
// - Dragging the list does not put the keyboard away (no interactive keyboard
//   dismissal). The Done link and return on an empty box still do.
// - The fades as a list step or a line appears are gone (no entering
//   animations).
// - The box draws in the system font at 17 points; NitroUI inputs take no font.
// - KeyboardAvoidingView becomes bottom padding from `useKeyboardInset`, which
//   also says whether the keyboard is up.
// - Finishing with nothing listed clears the onboarding draft, which now
//   outlives the flow.

import { Keyboard, useKeyboardInset, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { useReducer, useState } from 'react'

import { useSkipOnboarding } from '@/data/onboarding'
import { useOnboardingDraft } from '@/features/onboarding/draft'
import { OnboardingScaffold } from '@/features/onboarding/OnboardingScaffold'
import { hapticLight } from '@/lib/haptics'
import {
  addLine,
  buildPlan,
  isEmptyPlan,
  keepChoices,
  ONBOARDING_CATEGORY_ORDER,
  ONBOARDING_LINE_MAX,
  removeLine,
  type OnboardingCategory,
  type OnboardingLists,
} from '@/lib/onboarding'
import { useNav } from '@/nav/navigation'
import { colors, radii, spacing } from '@/theme/tokens'
import { Button } from '@/ui/Button'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

type CategoryCopy = {
  title: string
  instruction: string
  /** A second, quieter line under the instruction. */
  note: string
  /** An example line, so the input shows how to answer. */
  example: string
  /** Common answers that can be tapped instead of typed. */
  suggestions?: string[]
}

// The lists are a brain-dump: the point is to get everything out, not to get it tidy.
const DUMP_NOTE =
  'Don’t think about priority or when. Just get it out of your head. Trove will help you organise it later.'

const COPY: Record<OnboardingCategory, CategoryCopy> = {
  habits: {
    title: 'Routines',
    instruction: 'List everything you do every week.',
    note: 'Just name them. You’ll pick the days next.',
    example: 'Yoga',
    suggestions: ['Exercise', 'Walk', 'Read', 'Stretch', 'Meditate', 'Journal'],
  },
  work: {
    title: 'Work',
    instruction: 'List everything you need to do for work.',
    note: DUMP_NOTE,
    example: 'Reply to the client',
  },
  home: {
    title: 'Home',
    instruction: 'List everything that needs doing at home.',
    note: DUMP_NOTE,
    example: 'Fix the kitchen tap',
  },
  other: {
    title: 'Anything else',
    instruction: 'List everything else that’s on your mind.',
    note: DUMP_NOTE,
    example: 'Book the dentist',
  },
}

// Step 1 is the name; the four lists are steps 2 to 5.
const FIRST_LIST_STEP = 2

/**
 * The four lists: Routines, Work, Home, Anything else. Every step works the same
 * way — type a thing, press return, repeat — so there is one thing to learn.
 * Which list a line is typed under says what it becomes, so nothing is guessed.
 */
export function OnboardingCapture() {
  const nav = useNav()
  const draft = useOnboardingDraft()
  const skip = useSkipOnboarding()
  const [index, setIndex] = useState(0)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  // Renders again without changing anything, so the box is put back in step
  // with `text` after an edit that `text` did not take as typed.
  const [, resyncBox] = useReducer((count: number) => count + 1, 0)
  const keyboard = useKeyboardInset()
  const insets = useSafeAreaInsets()
  const keyboardUp = keyboard > 0

  const category = ONBOARDING_CATEGORY_ORDER[index]
  const copy = COPY[category]
  const lines = draft.lists[category]
  const isLast = index === ONBOARDING_CATEGORY_ORDER.length - 1
  const pending = text.trim().length > 0
  const suggestions = (copy.suggestions ?? []).filter(
    (suggestion) => !lines.some((line) => line.toLowerCase() === suggestion.toLowerCase()),
  )

  function withLine(lists: OnboardingLists, raw: string): OnboardingLists {
    const next = addLine(lists[category], raw)
    return next === lists[category] ? lists : { ...lists, [category]: next }
  }

  function add(raw: string) {
    const next = withLine(draft.lists, raw)
    if (next !== draft.lists) {
      hapticLight()
      draft.setLists(next)
    }
  }

  // `raw` comes straight from the box on return, so a quick return never acts
  // on text the screen has not caught up with yet.
  function submitLine(raw: string = text) {
    // Return on an empty box means "that's the lot": put the keyboard away,
    // which brings Continue back into view.
    if (!raw.trim()) {
      void Keyboard.dismiss()
      return
    }
    add(raw)
    setText('')
  }

  function onChangeBox(next: string) {
    if (next.includes('\n')) {
      // Return was pressed. The newline is the submit, not part of the line.
      submitLine(next.replace(/\n+/g, ' '))
      resyncBox()
      return
    }
    setText(next.slice(0, ONBOARDING_LINE_MAX))
    // The input's own `maxLength` would also swallow a return typed at the
    // limit, so the limit is kept here instead.
    if (next.length > ONBOARDING_LINE_MAX) resyncBox()
  }

  function remove(line: string) {
    hapticLight()
    draft.setLists({ ...draft.lists, [category]: removeLine(lines, line) })
  }

  async function onNext() {
    // Whatever is still in the box counts.
    const lists = withLine(draft.lists, text)
    if (lists !== draft.lists) draft.setLists(lists)
    setText('')
    if (!isLast) {
      setIndex(index + 1)
      return
    }
    const plan = buildPlan(lists)
    if (isEmptyPlan(plan)) {
      // Nothing listed anywhere: there is no day to show, so head straight in.
      setBusy(true)
      await skip.mutateAsync()
      draft.reset()
      nav.home()
      return
    }
    // Coming back through after a look at the review keeps what was chosen there.
    draft.setPlan(keepChoices(draft.plan, plan))
    nav.push('OnboardingReview')
  }

  function onBack() {
    setText('')
    // From the first list, back is the name step, which can exit onboarding.
    if (index === 0) nav.back()
    else setIndex(index - 1)
  }

  const hasAnything = lines.length > 0 || pending

  return (
    // `useKeyboardInset` leaves out the bottom safe area, on the assumption the
    // screen already pads for it. With the footer hidden nothing does, so add it.
    <View
      layout={{ flex: 1, paddingBottom: keyboardUp ? keyboard + insets.bottom : 0 }}
      style={{ background: colors.paper }}
    >
      <OnboardingScaffold
        step={FIRST_LIST_STEP + index}
        align="top"
        onBack={onBack}
        footer={
          // Continue sits at the bottom of the screen, so the keyboard covers it
          // while a list is being typed. Nothing below the box can be tapped by
          // mistake, and the list gets the room.
          keyboardUp ? undefined : (
            <View layout={{ gap: spacing.xs }}>
              <Button
                label="Continue"
                onPress={() => void onNext()}
                disabled={!hasAnything}
                loading={busy && hasAnything}
              />
              {/* Skip keeps its space when hidden, so adding the first line
                  does not shift the box and the button down the screen. */}
              <Pressable
                onPress={() => void onNext()}
                disabled={busy || hasAnything}
                layout={{ alignSelf: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}
                style={{ opacity: hasAnything ? 0 : 1 }}
              >
                <Text variant="meta" color={colors.inkSoft}>
                  Skip
                </Text>
              </Pressable>
            </View>
          )
        }
      >
        <Scroll layout={{ flex: 1 }} contentLayout={{ paddingTop: spacing.sm, paddingBottom: spacing.md }}>
          <Text font="Fraunces_600SemiBold" size={32} lineHeight={39}>
            {copy.title}
          </Text>
          <Text font="HankenGrotesk_500Medium" size={18} lineHeight={25} layout={{ marginTop: spacing.sm }}>
            {copy.instruction}
          </Text>
          <Text color={colors.inkSoft} layout={{ marginTop: spacing.sm }}>
            {copy.note}
          </Text>

          {suggestions.length > 0 ? (
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion}
                  onPress={() => add(suggestion)}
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
                  <Text variant="bodyMedium">{suggestion}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View layout={{ marginTop: spacing.lg }}>
            {lines.map((line) => (
              <View key={line}>
                <View layout={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text layout={{ flex: 1, paddingVertical: spacing.sm }}>{line}</Text>
                  <Pressable
                    onPress={() => remove(line)}
                    layout={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={18} color={colors.inkFaint} />
                  </Pressable>
                </View>
                <Divider />
              </View>
            ))}
          </View>
        </Scroll>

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
            placeholder={lines.length === 0 ? `e.g. ${copy.example}` : 'Add another'}
            // Multi-line only so that return reaches `onChangeBox`. The box is
            // one line tall; the padding centres that line in it.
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
