import { useRoute } from '@react-navigation/core'
import { View } from 'nitro-ui-renderer'

import { useNav } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Screen } from '@/ui/Screen'
import { Text } from '@/ui/Text'

/** Stands in for a screen that has not been ported to NitroUI yet. */
export function Placeholder() {
  const colors = useColors()
  const route = useRoute()
  const nav = useNav()
  return (
    <Screen padded>
      <View layout={{ flex: 1, justifyContent: 'center', gap: spacing.md }}>
        <Text variant="screenTitle">{route.name}</Text>
        <Text color={colors.inkSoft}>This screen has not been ported to NitroUI yet.</Text>
        <Button label="Back" variant="secondary" onPress={() => (nav.canGoBack() ? nav.back() : nav.home())} />
      </View>
    </Screen>
  )
}
