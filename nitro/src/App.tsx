import { QueryClientProvider } from '@tanstack/react-query'
import { View } from 'nitro-ui-renderer'

import { BillingSync } from '@/data/pro'
import { OnboardingDraftProvider } from '@/features/onboarding/draft'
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
          {/* Above the navigator so the draft survives moving between the onboarding screens. */}
          <OnboardingDraftProvider>
            <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
              <RootNavigator />
            </View>
          </OnboardingDraftProvider>
        </SpaceProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
