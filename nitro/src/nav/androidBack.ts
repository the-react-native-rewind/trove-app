// Android's system Back, for things a screen shows that are not routes.

import { useNavigation } from '@react-navigation/core'
import type { StackNavigationOptions } from 'nitro-ui-navigation'
import { useEffect, useRef } from 'react'

// Open layers across the app, innermost last. Back closes the last one.
const handlers: (() => void)[] = []

/**
 * While `active`, Android Back calls `handler` instead of leaving the screen.
 *
 * NitroUI has no global back handler, only a per-screen option, so a drawer or
 * a selection mode drawn inside a screen claims Back through that option for
 * as long as it is showing.
 */
export function useAndroidBack(active: boolean, handler: () => void) {
  const navigation = useNavigation()
  const latest = useRef(handler)
  latest.current = handler

  useEffect(() => {
    if (!active) return
    const run = () => latest.current()
    handlers.push(run)
    const options: StackNavigationOptions = { onAndroidBackPress: () => handlers[handlers.length - 1]?.() }
    navigation.setOptions(options)
    return () => {
      handlers.splice(handlers.indexOf(run), 1)
      if (handlers.length === 0) {
        const cleared: StackNavigationOptions = { onAndroidBackPress: undefined }
        navigation.setOptions(cleared)
      }
    }
  }, [active, navigation])
}
