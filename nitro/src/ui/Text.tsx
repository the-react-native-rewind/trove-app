import { Platform } from 'nitro-ui-core'
import { TapGestureRecognizer, Text as NativeText, type ColorValue } from 'nitro-ui-renderer'
import { useMemo, useRef, type ComponentProps } from 'react'

import { colors, type as typeScale } from '@/theme/tokens'

import { fontAssets, type FontName } from './fonts'

type NativeTextProps = ComponentProps<typeof NativeText>

export type TextVariant = keyof typeof typeScale

/** Anything that can be written inline in JSX text. Falsy pieces are dropped. */
export type TextChild = string | number | null | undefined | false | TextChild[]

export type TextProps = {
  children?: TextChild
  /** A step of the type scale in the theme tokens. Defaults to `body`. */
  variant?: TextVariant
  color?: ColorValue
  /** Overrides the variant's typeface. */
  font?: FontName
  /** Overrides the variant's size, in points. */
  size?: number
  lineHeight?: number
  align?: 'start' | 'center' | 'end'
  /** Shorthand for `align="center"`. */
  center?: boolean
  numberOfLines?: number
  uppercase?: boolean
  onPress?: () => void
  layout?: NativeTextProps['layout']
  style?: NativeTextProps['style']
}

// On Android a text measured inside a row can come out a hair too narrow and
// lose its last glyph (NitroUI issue #867). A trailing hair space takes the
// loss instead of a letter.
const TAIL = Platform.OS === 'android' ? '\u200A' : ''

function flatten(child: TextChild): string {
  if (child === null || child === undefined || child === false) return ''
  if (Array.isArray(child)) return child.map(flatten).join('')
  return String(child)
}

/**
 * Text in Trove's type scale.
 *
 * NitroUI text takes a single string, so children are joined into one; a
 * nested `<Text>` cannot restyle part of a line.
 */
export function Text({
  children,
  variant = 'body',
  color = colors.ink,
  font,
  size,
  lineHeight,
  align,
  center,
  numberOfLines,
  uppercase,
  onPress,
  layout,
  style,
}: TextProps) {
  const scale = typeScale[variant]
  const upper = uppercase ?? ('textTransform' in scale && scale.textTransform === 'uppercase')
  const content = flatten(children)

  const onPressRef = useRef(onPress)
  onPressRef.current = onPress
  const pressable = onPress !== undefined
  const recognizers = useMemo(() => {
    if (!pressable) return undefined
    const tap = new TapGestureRecognizer()
    tap.onTap = () => onPressRef.current?.()
    return [tap]
  }, [pressable])

  return (
    <NativeText
      font={fontAssets[font ?? scale.fontFamily]}
      fontSize={size ?? scale.fontSize}
      lineHeight={lineHeight ?? (size === undefined ? scale.lineHeight : undefined)}
      color={color}
      textAlign={align ?? (center ? 'center' : undefined)}
      numberOfLines={numberOfLines}
      ellipsizeMode={numberOfLines === undefined ? undefined : 'tail'}
      gestureRecognizers={recognizers}
      layout={layout}
      style={style}
    >
      {(upper ? content.toUpperCase() : content) + TAIL}
    </NativeText>
  )
}
