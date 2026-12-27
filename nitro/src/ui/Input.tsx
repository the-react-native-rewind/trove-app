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

import { viewTraits } from '@/platform/viewTraits'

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
  /** Which keyboard opens. Defaults to the ordinary text keyboard. */
  keyboardType?: 'default' | 'email-address' | 'number-pad' | 'numeric' | 'decimal-pad' | 'phone-pad' | 'url'
  /**
   * What the field holds, so the system and password managers can offer to
   * fill it. A `secure` field with none set counts as a password.
   */
  autoComplete?: 'off' | 'email' | 'username' | 'password' | 'new-password' | 'one-time-code' | 'name' | 'url'
  /** Defaults to `sentences`, or `none` for email, URL and secure fields. */
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
  /** Defaults to true, or false for email, URL and secure fields. */
  autoCorrect?: boolean
  /**
   * Anything but `default` on a multiline field makes return submit instead
   * of starting a new line.
   */
  returnKeyType?: 'default' | 'done' | 'go' | 'next' | 'search' | 'send'
  /** The return key was pressed. */
  onSubmitEditing?: () => void
  /** Whether the return key also puts the keyboard away. Defaults to true. */
  blurOnSubmit?: boolean
  layout?: TextInputProps['layout']
  style?: TextInputProps['style']
  ref?: Ref<InputHandle>
}

const BULLET = '•'

/** Whether `next` is `before` with a single line break typed into it. */
function isReturn(before: string, next: string): boolean {
  if (next.length !== before.length + 1) return false
  let at = 0
  while (at < before.length && before[at] === next[at]) at += 1
  return next[at] === '\n' && next.slice(at + 1) === before.slice(at)
}

// iOS hides a secure field's text itself, which is also what lets password
// managers fill it. Android still shows bullets drawn here.
const NATIVE_SECURE = Platform.OS === 'ios'

const KEYBOARDS = {
  default: 'default',
  'email-address': 'email',
  'number-pad': 'number',
  numeric: 'decimal',
  'decimal-pad': 'decimal',
  'phone-pad': 'phone',
  url: 'url',
} as const

const CONTENT = {
  off: 'none',
  email: 'email',
  username: 'username',
  password: 'password',
  'new-password': 'newpassword',
  'one-time-code': 'onetimecode',
  name: 'name',
  url: 'url',
} as const

/**
 * A text field driven by `value` and `onChangeText`.
 *
 * NitroUI's TextInput is uncontrolled: it takes an initial value and is
 * changed afterwards through its ref. This keeps the native field in step
 * with `value` when the parent changes it, for example to clear a form.
 *
 * Keyboard type, autofill, capitalisation and the return key are not part of
 * NitroUI 0.6.0's TextInput. They are applied to the platform field through
 * the app-local ViewTraits module (see `platform/viewTraits`).
 *
 * On Android `secure` shows bullets in the field while the real text is
 * tracked here.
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
  keyboardType = 'default',
  autoComplete,
  autoCapitalize,
  autoCorrect,
  returnKeyType = 'default',
  onSubmitEditing,
  blurOnSubmit = true,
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
  const bullets = secure && !NATIVE_SECURE
  const submitsOnReturn = multiline && returnKeyType !== 'default'
  const latest = useRef({ onChangeText, maxLength, editable, secure: bullets, onSubmitEditing, submitsOnReturn, blurOnSubmit })
  latest.current = { onChangeText, maxLength, editable, secure: bullets, onSubmitEditing, submitsOnReturn, blurOnSubmit }

  const shown = (text: string) => (bullets ? BULLET.repeat(text.length) : text)

  const plain = secure || keyboardType === 'email-address' || keyboardType === 'url'
  const keyboard = KEYBOARDS[keyboardType]
  const content = CONTENT[autoComplete ?? (secure ? 'password' : 'off')]
  const capitalization = autoCapitalize ?? (plain ? 'none' : 'sentences')
  const autocorrect = autoCorrect ?? !plain
  useLayoutEffect(() => {
    const field = native.current
    if (!field) return
    try {
      viewTraits.setTextInputTraits(
        field,
        keyboard,
        content,
        capitalization,
        autocorrect,
        secure && NATIVE_SECURE,
        returnKeyType,
        blurOnSubmit,
      )
    } catch {
      // The field keeps the default keyboard.
    }
  }, [keyboard, content, capitalization, autocorrect, secure, returnKeyType, blurOnSubmit])

  useLayoutEffect(() => {
    const field = native.current
    if (!field || multiline) return
    try {
      viewTraits.setOnSubmit(field, () => latest.current.onSubmitEditing?.())
    } catch {
      // The return key keeps its default behaviour.
    }
  }, [multiline])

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
      onTextChanged={(change) => {
        // Text the system put in without asking first, such as a password
        // manager filling the field, never reaches onBeforeTextChange.
        const options = latest.current
        if (options.secure || !options.editable) return
        if (change.text === current.current) return
        current.current = change.text
        unacknowledged.current.push(change.text)
        options.onChangeText(change.text)
      }}
      onBeforeTextChange={(edit) => {
        const options = latest.current
        if (!options.editable) return edit.text

        let next = edit.proposedText
        if (options.submitsOnReturn && isReturn(edit.text, next)) {
          // Not from inside this callback: the field is still mid-edit, and
          // giving up focus now re-enters it.
          requestAnimationFrame(() => {
            if (latest.current.blurOnSubmit) native.current?.blur()
            latest.current.onSubmitEditing?.()
          })
          return edit.text
        }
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
