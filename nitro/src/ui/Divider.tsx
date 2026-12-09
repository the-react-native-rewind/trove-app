import { View, type ColorValue } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'

import { colors } from '@/theme/tokens'

/**
 * A one-point hairline.
 *
 * NitroUI borders are all-or-nothing: there is no `borderBottomWidth`. Where
 * the Expo app drew a single edge, put a Divider on that edge instead.
 */
export function Divider({
  color = colors.hairline,
  vertical = false,
  layout,
}: {
  color?: ColorValue
  vertical?: boolean
  layout?: ComponentProps<typeof View>['layout']
}) {
  return (
    <View
      layout={vertical ? { width: 1, alignSelf: 'stretch', ...layout } : { height: 1, alignSelf: 'stretch', ...layout }}
      style={{ background: color }}
    />
  )
}
