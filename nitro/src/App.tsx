import { QueryClientProvider } from '@tanstack/react-query'
import { View } from 'nitro-ui-renderer'

import { BillingSync } from '@/data/pro'
import { queryClient } from '@/lib/queryClient'
import { RootNavigator } from '@/nav/RootNavigator'
import { AuthProvider } from '@/providers/AuthProvider'
import { SpaceProvider } from '@/providers/SpaceProvider'
import { colors } from '@/theme/tokens'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SpaceProvider>
          <BillingSync />
          <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
            <RootNavigator />
          </View>
        </SpaceProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
