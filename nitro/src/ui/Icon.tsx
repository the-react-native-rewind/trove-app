import { Text as NativeText, type ColorValue } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { useColors } from '@/theme/useColors'

import { useFontScale } from './fontScale'
import { ionicons } from './fonts'
import glyphs from './ionicons.json'

export type IconName = keyof typeof glyphs

type NativeTextProps = ComponentProps<typeof NativeText>

export type IconProps = {
  name: IconName
  /** The glyph's size in points at the default text size. Defaults to 20. */
  size?: number
  color?: ColorValue
  layout?: NativeTextProps['layout']
}

/** An Ionicons glyph, drawn as text in the bundled icon font. */
export function Icon({ name, size: baseSize = 20, color: colorProp, layout }: IconProps) {
  const colors = useColors()
  const color = colorProp ?? colors.ink
  // Icons grow with the system text size setting, like the text beside them.
  const size = Math.round(baseSize * useFontScale())
  return (
    // Fixed to the glyph's square. Left to measure itself, a one-glyph text in
    // a row can come out a hair too narrow on Android and draw as an ellipsis
    // (NitroUI issue #867).
    <NativeText
      font={ionicons}
      fontSize={size}
      lineHeight={size}
      color={color}
      textAlign="center"
      numberOfLines={1}
      iosRenderer="core-text"
      layout={{ width: size + 1, height: size, flexShrink: 0, ...layout }}
    >
      {String.fromCodePoint(glyphs[name])}
    </NativeText>
  )
}
