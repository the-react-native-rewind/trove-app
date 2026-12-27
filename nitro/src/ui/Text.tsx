import { Platform } from 'nitro-ui-core'
import { TapGestureRecognizer, Text as NativeText, type ColorValue } from 'nitro-ui-renderer'
import { useCallback, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'

import { viewTraits, type NativeViewHandle } from '@/platform/viewTraits'
import { type as typeScale } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { useFontScale } from './fontScale'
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
  /** Draws a line through the text, as for a ticked item. */
  strikethrough?: boolean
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
  color: colorProp,
  font,
  size,
  lineHeight,
  align,
  center,
  numberOfLines,
  uppercase,
  strikethrough,
  onPress,
  layout,
  style,
}: TextProps) {
  const colors = useColors()
  const color = colorProp ?? colors.ink
  const scale = typeScale[variant]
  // Sizes follow the system text size setting, as React Native text does.
  const fontScale = useFontScale()
  const lineSpacing = lineHeight ?? (size === undefined ? scale.lineHeight : undefined)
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

  // NitroUI 0.6.0 text has no decoration, so the line is added to the
  // platform label. The renderer rebuilds the label's text whenever a prop
  // changes, which drops the line, so it is put back after every render.
  const native = useRef<NativeViewHandle | null>(null)
  const struck = useRef(false)
  const attach = useCallback((label: NativeViewHandle | null) => {
    native.current = label
  }, [])
  useLayoutEffect(() => {
    if (strikethrough === undefined && !struck.current) return
    const label = native.current
    if (!label) return
    try {
      viewTraits.setStrikethrough(label, strikethrough === true)
      struck.current = strikethrough === true
    } catch {
      // The text shows without the line.
    }
  })

  return (
    <NativeText
      ref={attach}
      font={fontAssets[font ?? scale.fontFamily]}
      fontSize={(size ?? scale.fontSize) * fontScale}
      lineHeight={lineSpacing === undefined ? undefined : lineSpacing * fontScale}
      color={color}
      textAlign={align ?? (center ? 'center' : undefined)}
      numberOfLines={numberOfLines}
      // Keep the default label renderer. Core Text is faster for one line, but
      // strikethrough is applied to the UILabel, and development builds warn
      // once for every Text that has not chosen a renderer.
      iosRenderer="label"
      ellipsizeMode={numberOfLines === undefined ? undefined : 'tail'}
      gestureRecognizers={recognizers}
      layout={layout}
      style={style}
    >
      {(upper ? content.toUpperCase() : content) + TAIL}
    </NativeText>
  )
}
