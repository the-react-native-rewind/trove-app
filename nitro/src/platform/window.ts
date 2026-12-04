// The app window's size in points, kept current across rotation and resizing.

import { useRootContext } from 'nitro-ui-renderer'
import { useEffect, useState } from 'react'

export type WindowSize = { width: number; height: number }

export function useWindowSize(): WindowSize {
  const controller = useRootContext()
  const [size, setSize] = useState<WindowSize>(() => {
    const frame = controller.view.getFrame()
    return { width: frame.width, height: frame.height }
  })
  useEffect(() => {
    const frame = controller.view.getFrame()
    setSize((current) =>
      current.width === frame.width && current.height === frame.height
        ? current
        : { width: frame.width, height: frame.height },
    )
    const subscription = controller.addOnSizeChangedListener((next) => {
      setSize({ width: next.width, height: next.height })
    })
    return () => subscription.remove()
  }, [controller])
  return size
}
