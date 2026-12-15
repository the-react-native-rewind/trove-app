import { AnimationCurve, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef } from 'react'

import { hapticLight } from '@/lib/haptics'
import { useColors } from '@/theme/useColors'

import { Pressable } from './Pressable'

const WIDTH = 48
const HEIGHT = 28
const THUMB = 22
const TRAVEL = WIDTH - THUMB - 6

export type SwitchProps = {
  value: boolean
  onValueChange: (value: boolean) => void
  disabled?: boolean
}

/** An on/off toggle. NitroUI 0.2.1 has no native switch, so this one is drawn. */
export function Switch({ value, onValueChange, disabled = false }: SwitchProps) {
  const colors = useColors()
  const thumb = useRef<ViewRef | null>(null)
  const first = useRef(true)

  useEffect(() => {
    const view = thumb.current
    if (view === null) return
    const offset = value ? TRAVEL : 0
    if (first.current) {
      first.current = false
      view.setTranslation(offset, 0, 0)
      return
    }
    view.animate(0.16, AnimationCurve.EaseOut, () => view.setTranslation(offset, 0, 0)).startAnimation()
  }, [value])

  return (
    <Pressable
      disabled={disabled}
      feedback="none"
      onPress={() => {
        hapticLight()
        onValueChange(!value)
      }}
      layout={{ width: WIDTH, height: HEIGHT, justifyContent: 'center', paddingHorizontal: 3 }}
      style={{
        background: value ? colors.brand : colors.hairline,
        cornerRadius: HEIGHT / 2,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View ref={thumb} layout={{ width: THUMB, height: THUMB }} style={{ background: colors.white, cornerRadius: THUMB / 2 }} />
    </Pressable>
  )
}
