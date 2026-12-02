import { ScrollView, ScrollViewContent } from 'nitro-ui-renderer'
import type { ComponentProps, ReactNode } from 'react'

type ContentProps = ComponentProps<typeof ScrollViewContent>
type ScrollProps = ComponentProps<typeof ScrollView>

export type ScrollViewProps = {
  children?: ReactNode
  /** Layout of the scrolling content: padding, gap and so on. */
  contentLayout?: ContentProps['layout']
  /** Layout of the scroll view itself. It fills its parent by default. */
  layout?: ScrollProps['layout']
  style?: ScrollProps['style']
  showsIndicator?: boolean
}

/** A vertical scroll view. Pairs NitroUI's ScrollView with its required content view. */
export function Scroll({ children, contentLayout, layout, style, showsIndicator = false }: ScrollViewProps) {
  return (
    <ScrollView layout={layout} style={style} showsVerticalScrollIndicator={showsIndicator}>
      <ScrollViewContent layout={contentLayout}>{children}</ScrollViewContent>
    </ScrollView>
  )
}
