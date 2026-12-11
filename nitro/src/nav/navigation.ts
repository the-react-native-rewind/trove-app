// Navigation commands, usable from screens, hooks and plain functions alike.

import { CommonActions, createNavigationContainerRef, useRoute } from '@react-navigation/core'
import { StackActions } from '@react-navigation/routers'
import { Keyboard } from 'nitro-ui-renderer'

import { resolveHref, sheetRoutes, type RouteName, type Routes } from './routes'

export const navigationRef = createNavigationContainerRef<Routes>()

type ParamsArg<Name extends RouteName> = undefined extends Routes[Name]
  ? [params?: Routes[Name]]
  : [params: Routes[Name]]

// Commands issued before the navigator mounts (for example by the auth guard
// on the first render) run once it is ready.
const queued: (() => void)[] = []

function run(command: () => void) {
  if (navigationRef.isReady()) command()
  else queued.push(command)
}

/** Call from NavigationContainer's `onReady`. */
export function flushQueuedNavigation() {
  for (const command of queued.splice(0)) command()
}

/** Puts the keyboard away. A screen or sheet arriving should not find one left up by the last. */
export function dismissKeyboard() {
  try {
    void Keyboard.dismiss().catch(() => {})
  } catch {
    // No keyboard to dismiss.
  }
}

export const nav = {
  push<Name extends RouteName>(name: Name, ...[params]: ParamsArg<Name>) {
    dismissKeyboard()
    run(() => navigationRef.dispatch(StackActions.push(name, params)))
  },
  replace<Name extends RouteName>(name: Name, ...[params]: ParamsArg<Name>) {
    run(() => navigationRef.dispatch(StackActions.replace(name, params)))
  },
  /** Makes `name` the only screen in the stack. */
  reset<Name extends RouteName>(name: Name, ...[params]: ParamsArg<Name>) {
    run(() => {
      const reset = CommonActions.reset({ index: 0, routes: [{ name, params }] })
      const open = navigationRef.getRootState()?.routes ?? []
      // Removing a screen that is showing as a native sheet crashes NitroUI
      // 0.2.1 on Android ("Fragment attached to a different FragmentManager").
      // Dismiss sheets first and reset once they are gone.
      if (open.some((route) => sheetRoutes.has(route.name as RouteName))) {
        navigationRef.dispatch(StackActions.popToTop())
        setTimeout(() => navigationRef.dispatch(reset), 350)
        return
      }
      navigationRef.dispatch(reset)
    })
  },
  back() {
    run(() => {
      if (navigationRef.canGoBack()) navigationRef.goBack()
    })
  },
  canGoBack(): boolean {
    return navigationRef.isReady() && navigationRef.canGoBack()
  },
  /** Back to the root of the app, dropping everything above it. */
  home() {
    nav.reset('Home')
  },
  /** Dismisses every screen above the first one. */
  popToTop() {
    run(() => {
      if (navigationRef.canGoBack()) navigationRef.dispatch(StackActions.popToTop())
    })
  },
  /**
   * Opens a path from the Expo app's URL space, such as `/invite/abc`.
   * Returns false when no route matches.
   */
  open(href: string, options: { replace?: boolean } = {}): boolean {
    const resolved = resolveHref(href)
    if (resolved === null) return false
    dismissKeyboard()
    const action = options.replace
      ? StackActions.replace(resolved.name, resolved.params)
      : StackActions.push(resolved.name, resolved.params)
    run(() => navigationRef.dispatch(action))
    return true
  },
  /** The route on top of the stack, or undefined before the navigator mounts. */
  currentRoute(): RouteName | undefined {
    if (!navigationRef.isReady()) return undefined
    return navigationRef.getCurrentRoute()?.name as RouteName | undefined
  },
}

export type Nav = typeof nav

/** Navigation commands. A hook for symmetry with `useParams`; the object is stable. */
export function useNav(): Nav {
  return nav
}

/** The parameters the current screen was opened with. */
export function useParams<Name extends RouteName>(): NonNullable<Routes[Name]> {
  const route = useRoute()
  return (route.params ?? {}) as NonNullable<Routes[Name]>
}
