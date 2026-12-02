import { Text as NativeText, type ColorValue } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { colors } from '@/theme/tokens'

import { ionicons } from './fonts'
import glyphs from './ionicons.json'

export type IconName = keyof typeof glyphs

type NativeTextProps = ComponentProps<typeof NativeText>

export type IconProps = {
  name: IconName
  /** The glyph's size in points. Defaults to 20. */
  size?: number
  color?: ColorValue
  layout?: NativeTextProps['layout']
}

/** An Ionicons glyph, drawn as text in the bundled icon font. */
export function Icon({ name, size = 20, color = colors.ink, layout }: IconProps) {
  return (
    <NativeText font={ionicons} fontSize={size} lineHeight={size} color={color} layout={layout}>
      {String.fromCodePoint(glyphs[name])}
    </NativeText>
  )
}
