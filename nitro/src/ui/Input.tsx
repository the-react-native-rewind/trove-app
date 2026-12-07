import { Platform } from 'nitro-ui-core'
import { TextInput, type TextInputRef } from 'nitro-ui-renderer'
import {
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type Ref,
} from 'react'

import { InSheetContext } from './sheetContext'

type TextInputProps = ComponentProps<typeof TextInput>

export type InputHandle = {
  focus(): void
  blur(): void
  clear(): void
}

export type InputProps = {
  value: string
  onChangeText: (text: string) => void
  placeholder?: string
  multiline?: boolean
  /** Hide what is typed, for passwords. */
  secure?: boolean
  maxLength?: number
  /** Set false to show the value without allowing edits. */
  editable?: boolean
  autoFocus?: boolean
  layout?: TextInputProps['layout']
  style?: TextInputProps['style']
  ref?: Ref<InputHandle>
}

const BULLET = '•'

/**
 * A text field driven by `value` and `onChangeText`.
 *
 * NitroUI's TextInput is uncontrolled: it takes an initial value and is
 * changed afterwards through its ref. This keeps the native field in step
 * with `value` when the parent changes it, for example to clear a form.
 *
 * NitroUI 0.2.1 also has no secure entry. `secure` gets the same effect by
 * showing bullets in the field while tracking the real text here.
 */
export function Input({
  value,
  onChangeText,
  placeholder,
  multiline = false,
  secure = false,
  maxLength,
  editable = true,
  autoFocus = false,
  layout,
  style,
  ref,
}: InputProps) {
  const native = useRef<TextInputRef | null>(null)
  // The real text in the field right now.
  const current = useRef(value)
  // Edits reported to the parent that it has not rendered back yet. Keys can
  // arrive faster than React re-renders, so `value` may briefly trail the
  // field; a trailing value must not be written back over newer typing.
  const unacknowledged = useRef<string[]>([])
  const latest = useRef({ onChangeText, maxLength, editable, secure })
  latest.current = { onChangeText, maxLength, editable, secure }

  const shown = (text: string) => (secure ? BULLET.repeat(text.length) : text)

  useImperativeHandle(ref, () => ({
    focus: () => void native.current?.focus(),
    blur: () => void native.current?.blur(),
    clear: () => {
      current.current = ''
      unacknowledged.current = ['']
      native.current?.setText('')
      latest.current.onChangeText('')
    },
  }), [])

  useEffect(() => {
    const reported = unacknowledged.current.lastIndexOf(value)
    if (reported !== -1) {
      // The parent caught up with something typed here.
      unacknowledged.current.splice(0, reported + 1)
      return
    }
    if (value === current.current) return
    // The parent set a value the user did not type, such as clearing a form.
    unacknowledged.current = []
    current.current = value
    native.current?.setText(shown(value))
  })

  useEffect(() => {
    if (!autoFocus) return
    // Focus needs an active window, which is not there yet on the first frame.
    const frame = requestAnimationFrame(() => void native.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [autoFocus])

  // A field removed while it has focus leaves the keyboard up over the screen
  // behind it. There is no keyboard API to dismiss it, so the field lets go of
  // focus itself on the way out.
  useLayoutEffect(() => {
    const field = native.current
    return () => {
      try {
        field?.blur()
      } catch {
        // Already released.
      }
    }
  }, [])

  // On Android a sheet hands focus to its first field as it opens, and the
  // keyboard comes up over a form nobody asked to edit. Give the focus back.
  const inSheet = useContext(InSheetContext)
  useEffect(() => {
    if (autoFocus || !inSheet || Platform.OS !== 'android') return
    const timers = [60, 250].map((ms) => setTimeout(() => void native.current?.blur(), ms))
    return () => timers.forEach(clearTimeout)
  }, [autoFocus, inSheet])

  return (
    <TextInput
      ref={native}
      defaultValue={shown(value)}
      placeholder={placeholder}
      multiline={multiline}
      layout={layout}
      style={style}
      onBeforeTextChange={(edit) => {
        const options = latest.current
        if (!options.editable) return edit.text

        let next = edit.proposedText
        if (options.secure) {
          // The field holds bullets, so work out what was typed or removed
          // from where the old and new strings stop matching.
          const before = edit.text
          let prefix = 0
          while (prefix < before.length && prefix < next.length && before[prefix] === next[prefix]) prefix += 1
          let suffix = 0
          while (
            suffix < before.length - prefix &&
            suffix < next.length - prefix &&
            before[before.length - 1 - suffix] === next[next.length - 1 - suffix]
          ) suffix += 1
          const inserted = next.slice(prefix, next.length - suffix)
          const removed = before.length - prefix - suffix
          next = current.current.slice(0, prefix) + inserted + current.current.slice(prefix + removed)
        }
        if (options.maxLength !== undefined && next.length > options.maxLength) {
          next = next.slice(0, options.maxLength)
        }
        if (next !== current.current) {
          current.current = next
          unacknowledged.current.push(next)
          options.onChangeText(next)
        }
        return options.secure ? BULLET.repeat(next.length) : next
      }}
    />
  )
}
