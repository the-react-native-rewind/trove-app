import { View } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { hapticLight, hapticMedium } from '@/lib/haptics'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Pressable } from './Pressable'
import { cardShadow } from './shadows'
import { Spinner } from './Spinner'
import { Text } from './Text'

type ViewProps = ComponentProps<typeof View>

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'lg'
type Haptic = 'light' | 'medium' | 'none'

export type ButtonProps = {
  label: string
  onPress?: () => void
  variant?: Variant
  size?: Size
  loading?: boolean
  disabled?: boolean
  /** Stretch to the parent's width. Defaults to true. */
  fullWidth?: boolean
  /** Primary buttons tick lightly. Pass `none` when the handler plays its own. */
  haptic?: Haptic
  layout?: ViewProps['layout']
}

const variantsFor = (colors: Palette): Record<Variant, { style: ViewProps['style']; borderWidth: number; text: string }> => ({
  primary: { style: { background: colors.brand, boxShadow: cardShadow }, borderWidth: 0, text: colors.onBrand },
  secondary: { style: { background: colors.surface, borderColor: colors.hairline }, borderWidth: 1, text: colors.ink },
  ghost: { style: {}, borderWidth: 0, text: colors.brand },
  danger: { style: { borderColor: colors.priorityHigh }, borderWidth: 1, text: colors.priorityHigh },
})

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled = false,
  fullWidth = true,
  haptic,
  layout,
}: ButtonProps) {
  const isDisabled = disabled || loading
  const resolvedHaptic = haptic ?? (variant === 'primary' ? 'light' : 'none')
  const look = variantsFor(useColors())[variant]

  return (
    <Pressable
      disabled={isDisabled}
      onPress={() => {
        if (resolvedHaptic === 'light') hapticLight()
        else if (resolvedHaptic === 'medium') hapticMedium()
        onPress?.()
      }}
      layout={{
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: fullWidth ? 'stretch' : undefined,
        paddingVertical: (size === 'lg' ? spacing.md : spacing.sm) + 2,
        paddingHorizontal: spacing.lg,
        borderWidth: look.borderWidth,
        ...layout,
      }}
      style={{ ...look.style, cornerRadius: radii.button, opacity: isDisabled ? 0.5 : 1 }}
    >
      {loading ? <Spinner color={look.text} /> : <Text variant="button" color={look.text}>{label}</Text>}
    </Pressable>
  )
}
