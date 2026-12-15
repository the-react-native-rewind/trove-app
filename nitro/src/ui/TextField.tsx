import { View } from 'nitro-ui-renderer'
import type { ReactNode, Ref } from 'react'

import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

import { Icon, type IconName } from './Icon'
import { Input, type InputHandle, type InputProps } from './Input'
import { Text } from './Text'

export type TextFieldProps = Omit<InputProps, 'layout' | 'style' | 'ref'> & {
  label: string
  helper?: string
  error?: string | null
  leftIcon?: IconName
  rightElement?: ReactNode
  /** Height of the input in points. Defaults to 46, or 96 when multiline. */
  inputHeight?: number
  ref?: Ref<InputHandle>
}

/** A labelled input with optional helper or error text beneath it. */
export function TextField({ label, helper, error, leftIcon, rightElement, inputHeight, ref, ...input }: TextFieldProps) {
  const colors = useColors()
  return (
    <View layout={{ gap: spacing.xs }}>
      <Text variant="label" color={colors.inkSoft} layout={{ marginLeft: 2 }}>
        {label}
      </Text>
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          paddingHorizontal: spacing.md,
        }}
        style={{
          background: colors.surface,
          borderColor: error ? colors.priorityHigh : colors.hairline,
          cornerRadius: radii.button,
        }}
      >
        {leftIcon ? <Icon name={leftIcon} size={18} color={colors.inkFaint} layout={{ marginRight: spacing.sm }} /> : null}
        <Input
          ref={ref}
          {...input}
          layout={{ flex: 1, height: inputHeight ?? (input.multiline ? 96 : 46), paddingVertical: input.multiline ? spacing.md : 0 }}
        />
        {rightElement}
      </View>
      {error ? (
        <Text variant="meta" color={colors.priorityHigh} layout={{ marginLeft: 2 }}>
          {error}
        </Text>
      ) : helper ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ marginLeft: 2 }}>
          {helper}
        </Text>
      ) : null}
    </View>
  )
}
