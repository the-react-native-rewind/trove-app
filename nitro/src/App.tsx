import { QueryClientProvider } from '@tanstack/react-query'
import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useAutoRefresh } from '@/data/autoRefresh'
import '@/data/dayEnd'
import { BillingSync } from '@/data/pro'
import { CelebrationHost } from '@/features/CelebrationHost'
import { IntroSplash } from '@/features/IntroSplash'
import { OnboardingDraftProvider } from '@/features/onboarding/draft'
import { queryClient } from '@/lib/queryClient'
import { RootNavigator } from '@/nav/RootNavigator'
import { AuthProvider } from '@/providers/AuthProvider'
import { SpaceProvider } from '@/providers/SpaceProvider'
import { useColors } from '@/theme/useColors'

function AutoRefresh() {
  useAutoRefresh()
  return null
}

export function App() {
  const colors = useColors()
  const [introDone, setIntroDone] = useState(false)
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SpaceProvider>
          <BillingSync />
          <CelebrationHost />
          <AutoRefresh />
          {/* Above the navigator so the draft survives moving between the onboarding screens. */}
          <OnboardingDraftProvider>
            <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
              <RootNavigator />
              {/* Over the navigator, as in the Expo app, so the first screen loads beneath it. */}
              {introDone ? null : <IntroSplash onDone={() => setIntroDone(true)} />}
            </View>
          </OnboardingDraftProvider>
        </SpaceProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
