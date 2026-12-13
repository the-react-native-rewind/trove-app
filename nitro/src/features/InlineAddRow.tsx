// Ported from src/components/InlineAddRow.tsx.
//
// Changed: NitroUI inputs have no submit event and no blur event.
// - Return still adds the line. The box is a multiline input only so that the
//   return key reaches it as a newline: a draft that gains one is committed
//   and the box is cleared, which keeps the keyboard up for the next line.
// - A button at the end of the open row does what the keyboard used to do on
//   its own. With text in the box it adds the line; with the box empty it
//   closes the row, which is what leaving it empty (blur) did.
//
// Dropped: the accessibility label. `label` is still accepted so callers
// keep the same props.
//
// Added for the Planner: the row reports its draft (`onDraftChange`) and shows
// `children` under the box while open, so the day can offer actions you
// already have that match what you are typing. `clearKey` empties the box when
// one of those is taken instead.

import { View } from 'nitro-ui-renderer'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { hapticLight } from '@/lib/haptics'
import { colors, spacing } from '@/theme/tokens'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'

const ROW_HEIGHT = 44
// NitroUI inputs draw 17pt system text. A multiline one starts at the top, so
// this pads a single line down to the middle of the row.
const INPUT_PAD_TOP = 12

/**
 * A short, quiet seam between rows that opens a text box in place.
 *
 * Closed it is barely there — a small + in the row gutter and a hairline — so
 * it reads as a gap you can write in rather than another control. Tapping it
 * puts the cursor exactly where you are looking, which beats reaching for the
 * bottom of the screen and losing your spot.
 *
 * It stays open after each line so you can empty your head in one go, and
 * closes itself when you leave it empty.
 */
export function InlineAddRow({
  placeholder,
  open,
  onOpenChange,
  onSubmit,
  onDraftChange,
  clearKey,
  children,
}: {
  /** Shown in the open text box. */
  placeholder: string
  /** What tapping the closed seam announces, e.g. "Add a line here". Unused here. */
  label: string
  /**
   * Held by the parent: adding a line can move this seam to a different row.
   * Owning the flag up there is what keeps the box open and the keyboard up so
   * you can write the next one.
   */
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (text: string) => void
  /** Called with the box's text as it changes. */
  onDraftChange?: (text: string) => void
  /** Change it to empty the box. */
  clearKey?: number
  /** Shown under the box while the row is open. */
  children?: ReactNode
}) {
  const [draft, setDraftState] = useState('')
  const report = useRef(onDraftChange)
  report.current = onDraftChange
  function setDraft(next: string) {
    setDraftState(next)
    report.current?.(next)
  }
  const lastClear = useRef(clearKey)
  useEffect(() => {
    if (clearKey === lastClear.current) return
    lastClear.current = clearKey
    setDraft('')
    setCommits((count) => count + 1)
  }, [clearKey])
  // Bumped on every commit. When a whole line arrives in one edit (a paste
  // ending in a newline) the draft is '' before and after, so nothing else
  // would re-render the input and let it clear the native field.
  const [, setCommits] = useState(0)

  function submit(raw: string) {
    const text = raw.replace(/\s+/g, ' ').trim()
    if (!text) {
      // Nothing worth keeping: a draft of spaces should not come back when
      // the row is opened again.
      setDraft('')
      onOpenChange(false)
      return
    }
    setDraft('')
    setCommits((count) => count + 1)
    onSubmit(text)
  }

  if (!open) {
    return (
      <Pressable
        onPress={() => {
          hapticLight()
          onOpenChange(true)
        }}
        // Short, and just the +: no rule across the row, so it reads as a place
        // to write rather than a line dividing the day in two.
        layout={{ height: 28, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm }}
      >
        <Gutter color={colors.inkFaint} />
      </Pressable>
    )
  }

  const hasText = draft.trim() !== ''

  return (
    <View>
      <View layout={{ minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm }}>
        <Gutter color={colors.inkSoft} />
        <Input
          value={draft}
          onChangeText={(next) => {
            // The return key. There is no submit event to listen for.
            if (next.includes('\n')) submit(next)
            else setDraft(next)
          }}
          placeholder={placeholder}
          multiline
          autoFocus
          layout={{ flex: 1, height: ROW_HEIGHT, paddingTop: INPUT_PAD_TOP }}
        />
        <Pressable
          onPress={() => submit(draft)}
          layout={{ width: ROW_HEIGHT, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
        >
          {hasText ? (
            <Icon name="arrow-up-circle" size={24} color={colors.brand} />
          ) : (
            <Icon name="close" size={18} color={colors.inkFaint} />
          )}
        </Pressable>
      </View>
      {children}
      <Divider />
    </View>
  )
}

/** 44pt, so the + lines up with the checkboxes above it. */
function Gutter({ color }: { color: string }) {
  return (
    <View layout={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="add" size={16} color={color} />
    </View>
  )
}
