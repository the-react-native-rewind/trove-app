import { createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'
import { useEffect, useLayoutEffect, useState, type ComponentType } from 'react'

import { useProfile } from '@/data/profile'
import { parseAuthCallback } from '@/lib/authLink'
import { hrefAfterSignIn } from '@/lib/pendingOAuth'
import { getInitialURL, onURL, pathFromURL } from '@/platform/linking'
import { releaseSplash } from '@/platform/splash'
import { useAuth } from '@/providers/AuthProvider'
import { OverlayBoundary } from '@/ui/Overlay'

import { flushQueuedNavigation, nav, navigationRef } from './navigation'
import { sheetRoutes, type RouteName, type Routes } from './routes'
import { screens } from './screens'

const Stack = createStackNavigator<Routes>()

/** Gives a screen its own layer for in-screen sheets, menus and toasts. */
function withOverlays(Screen: ComponentType): ComponentType {
  return function ScreenWithOverlays() {
    return (
      <OverlayBoundary>
        <Screen />
      </OverlayBoundary>
    )
  }
}

const routeComponents = Object.fromEntries(
  (Object.keys(screens) as RouteName[]).map((name) => [name, withOverlays(screens[name])]),
) as Record<RouteName, ComponentType>

const signedOutRoutes: ReadonlySet<RouteName> = new Set(['Welcome', 'SignIn', 'SignUp'])
const onboardingRoutes: ReadonlySet<RouteName> = new Set([
  'OnboardingName',
  'OnboardingMorningWhy',
  'OnboardingMorning',
  'OnboardingEvening',
  'OnboardingNeedle',
  'OnboardingYourDay',
])
// Reachable whether or not someone is signed in.
const openRoutes: ReadonlySet<RouteName> = new Set(['Invite', 'OAuthConsent'])

/**
 * Keeps the visible screen consistent with who is signed in: signed-out
 * people stay on the welcome and auth screens, new accounts go through
 * onboarding, and a password-recovery link lands on the reset screen.
 */
function useAuthGuard(route: RouteName | undefined) {
  const { session, initializing, recovery } = useAuth()
  const { data: profile, isLoading: profileLoading } = useProfile()

  useEffect(() => {
    if (initializing || route === undefined) return
    const signedOutScreen = signedOutRoutes.has(route)
    const onboarding = onboardingRoutes.has(route)
    const open = openRoutes.has(route)

    if (recovery) {
      if (route !== 'ResetPassword') nav.replace('ResetPassword')
      return
    }

    if (!session) {
      // Onboarding's first step is reachable signed out: it signs in anonymously.
      if (!signedOutScreen && !onboarding && !open) nav.reset('Welcome')
      return
    }

    // Signed in but never onboarded (a new anonymous or email account).
    if (!profileLoading && profile && !profile.onboarded_at && !onboarding && !open) {
      nav.reset('OnboardingName')
      return
    }

    // Only leave the auth screens automatically. Doing this from every route
    // would send someone who dismissed an invite straight back to it.
    if (signedOutScreen) {
      void hrefAfterSignIn().then((href) => {
        nav.reset('Home')
        if (href !== '/') nav.open(href)
      })
    }
  }, [session, initializing, recovery, route, profile, profileLoading])
}

export function RootNavigator() {
  const { session, initializing } = useAuth()
  const [route, setRoute] = useState<RouteName | undefined>(undefined)
  useAuthGuard(route)

  // The launch screen stays up until the stored session is known, so the
  // first thing drawn is the right screen.
  useLayoutEffect(() => {
    if (!initializing) releaseSplash()
  }, [initializing])

  // A link into the app opens its screen, as Expo Router did from the URL.
  // Sign-in and recovery links carry tokens instead; AuthProvider takes those.
  useEffect(() => {
    if (initializing) return
    const openLink = (url: string | null) => {
      if (!url || parseAuthCallback(url)) return
      const path = pathFromURL(url)
      if (path && path !== '/') nav.open(path)
    }
    void getInitialURL().then(openLink)
    return onURL(openLink)
  }, [initializing])

  if (initializing) return null

  const track = () => setRoute(nav.currentRoute())

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        flushQueuedNavigation()
        track()
      }}
      onStateChange={track}
    >
      <Stack.Navigator
        initialRouteName={session ? 'Home' : 'Welcome'}
        // Every screen draws its own header; see ui/Header.
        screenOptions={{ headerShown: false }}
      >
        {(Object.keys(screens) as RouteName[]).map((name) => (
          <Stack.Screen
            key={name}
            name={name}
            component={routeComponents[name]}
            options={
              sheetRoutes.has(name)
                ? { presentation: 'modal', sheetAllowedDetents: [1], sheetGrabberVisible: false }
                : undefined
            }
          />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
