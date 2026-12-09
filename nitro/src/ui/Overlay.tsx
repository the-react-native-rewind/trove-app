import { useIsFocused } from '@react-navigation/core'
import { View } from 'nitro-ui-renderer'
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { ToastHost } from './toast'

type Boundary = { set(id: string, node: ReactNode | null): void }

const BoundaryContext = createContext<Boundary | null>(null)

/**
 * The layer a screen's overlays draw into: menus, in-screen sheets, toasts.
 *
 * NitroUI has no Modal component, so anything that must cover the screen is
 * drawn as the last child of the screen itself. Each screen gets its own
 * boundary (the navigator wraps every route in one), which keeps overlays
 * visible when the screen is presented as a native sheet.
 */
export function OverlayBoundary({ children }: { children: ReactNode }) {
  const [overlays, setOverlays] = useState<ReadonlyMap<string, ReactNode>>(new Map())
  const focused = useIsFocused()

  const boundary = useMemo<Boundary>(
    () => ({
      set(id, node) {
        setOverlays((current) => {
          if (node === null && !current.has(id)) return current
          const next = new Map(current)
          if (node === null) next.delete(id)
          else next.set(id, node)
          return next
        })
      },
    }),
    [],
  )

  return (
    <BoundaryContext.Provider value={boundary}>
      <View layout={{ flex: 1 }}>
        {children}
        {[...overlays].map(([id, node]) => (
          <Fragment key={id}>{node}</Fragment>
        ))}
        {/* Toasts show on whichever screen is in front. */}
        {focused ? <ToastHost /> : null}
      </View>
    </BoundaryContext.Provider>
  )
}

/**
 * Draws its children over the whole screen, wherever in the tree it is used.
 * Children should position themselves absolutely.
 */
export function Overlay({ children }: { children: ReactNode }) {
  const boundary = useContext(BoundaryContext)
  if (boundary === null) throw new Error('Overlay must be used inside an OverlayBoundary.')
  const id = useId()

  useEffect(() => {
    boundary.set(id, children)
  })
  useEffect(() => () => boundary.set(id, null), [boundary, id])

  return null
}
