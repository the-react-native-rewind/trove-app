import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ComponentProps, ReactNode } from 'react'

import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'

type ViewProps = ComponentProps<typeof View>
type Edge = 'top' | 'bottom'

export type ScreenProps = {
  children?: ReactNode
  /** Add the standard horizontal page padding. */
  padded?: boolean
  /** Which safe-area edges to pad. Defaults to both. */
  edges?: Edge[]
  layout?: ViewProps['layout']
}

/** A full-page container on the paper background, kept inside the safe area. */
export function Screen({ children, padded = false, edges = ['top', 'bottom'], layout }: ScreenProps) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View
      layout={{
        flex: 1,
        paddingTop: edges.includes('top') ? insets.top : 0,
        paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
        paddingHorizontal: padded ? spacing.lg : 0,
        ...layout,
      }}
      style={{ background: colors.paper }}
    >
      {children}
    </View>
  )
}
