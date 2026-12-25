import { View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

type ViewProps = ComponentProps<typeof View>

/** Brief spring scale when `active` flips from false to true. Unticking stays still. */
export function CompletePulse({
  active,
  children,
  layout,
  style,
}: {
  active: boolean
  children?: ReactNode
  layout?: ViewProps['layout']
  style?: ViewProps['style']
}) {
  const view = useRef<ViewRef | null>(null)
  const wasActive = useRef(active)

  useEffect(() => {
    const becameDone = active && !wasActive.current
    wasActive.current = active
    if (!becameDone) return
    const node = view.current
    if (node === null) return
    node.setScale(1.045, 1.045, 1)
    node.animateSpring(0.42, 0.72, () => {
      node.setScale(1, 1, 1)
    }).startAnimation()
  }, [active])

  return (
    <View ref={view} layout={layout} style={style}>
      {children}
    </View>
  )
}
