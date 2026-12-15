import { AnimationCurve, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef, useSyncExternalStore } from 'react'

import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Pressable } from './Pressable'
import { floatingShadow } from './shadows'
import { Text } from './Text'

type ToastType = 'success' | 'error' | 'info' | 'undo'

export type ToastOptions = {
  type?: ToastType
  text1: string
  text2?: string
  /** How long it stays up, in milliseconds. Defaults to 3000. */
  visibilityTime?: number
  /** For `undo` toasts: runs when Undo is pressed. */
  onUndo?: () => void
}

type Current = (ToastOptions & { id: number }) | undefined

let current: Current
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(next: Current) {
  current = next
  for (const listener of listeners) listener()
}

/** Shows a brief message at the top of the screen. Callable from anywhere. */
export const Toast = {
  show(options: ToastOptions) {
    // NitroUI's clearTimeout throws on undefined (upstream issue #903).
    if (timer !== undefined) clearTimeout(timer)
    set({ ...options, id: nextId++ })
    timer = setTimeout(() => set(undefined), options.visibilityTime ?? 3000)
  },
  hide() {
    if (timer !== undefined) clearTimeout(timer)
    set(undefined)
  },
}

export function showUndoToast(text1: string, onUndo: () => void) {
  Toast.show({ type: 'undo', text1, visibilityTime: 4500, onUndo })
}

const accentsFor = (colors: Palette): Record<ToastType, string> => ({
  success: colors.brand,
  error: colors.priorityHigh,
  info: colors.honey,
  undo: colors.honey,
})

/** Renders the current toast. Mount once, above the navigator. */
export function ToastHost() {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const toast = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
  const card = useRef<ViewRef | null>(null)

  useEffect(() => {
    const view = card.current
    if (view === null || toast === undefined) return
    view.opacity = 0
    view.setTranslation(0, -12, 0)
    view.animate(0.2, AnimationCurve.EaseOut, () => {
      view.opacity = 1
      view.setTranslation(0, 0, 0)
    }).startAnimation()
  }, [toast?.id])

  if (toast === undefined) return null
  const type = toast.type ?? 'info'

  return (
    <View
      isUserInteractionEnabled={type === 'undo'}
      layout={{ position: 'absolute', top: insets.top + spacing.md, left: 0, right: 0, alignItems: 'center' }}
    >
      <View
        key={toast.id}
        ref={card}
        layout={{ flexDirection: 'row', alignItems: 'stretch', width: '88%', maxWidth: 420, borderWidth: 1, overflow: 'hidden' }}
        style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card, boxShadow: floatingShadow }}
      >
        <View layout={{ width: 4 }} style={{ background: accentsFor(colors)[type] }} />
        <View layout={{ flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, gap: 2 }}>
          <Text variant="cardTitle" numberOfLines={1}>{toast.text1}</Text>
          {toast.text2 ? <Text variant="meta" color={colors.inkSoft} numberOfLines={1}>{toast.text2}</Text> : null}
        </View>
        {type === 'undo' ? (
          <Pressable
            onPress={() => {
              toast.onUndo?.()
              Toast.hide()
            }}
            layout={{ justifyContent: 'center', paddingRight: spacing.lg, paddingLeft: spacing.sm }}
          >
            <Text variant="bodyMedium" color={colors.brandDeep}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}
