import { AnimationCurve, Image, type ViewSpec } from 'nitro-ui-renderer'
import { ImageLoader } from 'nitro-ui-renderer/hybrids'
import { useCallback, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'

import { afterAnimation, onNextFrame } from './animation'

type ImageProps = ComponentProps<typeof Image>

// One loader per URL, so every view of the same image shares one download
// and one decoded copy.
const loaders = new Map<string, ImageLoader>()

// URLs whose bytes have arrived, and what is waiting on the others. An image
// view reports nothing when it shows its image, so this is the nearest signal
// a fade can start from.
const fetched = new Set<string>()
const waiting = new Map<string, Set<() => void>>()

function markFetched(uri: string) {
  fetched.add(uri)
  const listeners = waiting.get(uri)
  waiting.delete(uri)
  listeners?.forEach((listener) => listener())
}

/** Calls `listener` once the URL's bytes arrive. Returns a function that cancels the call. */
function whenFetched(uri: string, listener: () => void): () => void {
  let listeners = waiting.get(uri)
  if (listeners === undefined) {
    listeners = new Set()
    waiting.set(uri, listeners)
  }
  listeners.add(listener)
  return () => {
    waiting.get(uri)?.delete(listener)
  }
}

function loaderFor(uri: string): ImageLoader {
  let loader = loaders.get(uri)
  if (loader === undefined) {
    loader = new ImageLoader(async () => {
      const response = await fetch(uri)
      if (!response.ok) throw new Error(`Image request failed: ${response.status}`)
      const bytes = await response.arrayBuffer()
      markFetched(uri)
      return bytes
    })
    loaders.set(uri, loader)
  }
  return loader
}

export type RemoteImageProps = {
  uri: string
  resizeMode?: ImageProps['resizeMode']
  layout?: ImageProps['layout']
  style?: ImageProps['style']
  /**
   * Milliseconds over which the image fades in once it has been fetched, as
   * expo-image's `transition` did. An image fetched earlier shows at once.
   * Leave it out for no fade. Set it for the life of the view, not on and off.
   */
  fadeIn?: number
}

/** An image fetched over HTTP. NitroUI's Image takes a loader rather than a URL. */
export function RemoteImage({ uri, resizeMode = 'cover', layout, style, fadeIn }: RemoteImageProps) {
  if (fadeIn !== undefined && fadeIn > 0) {
    return <FadingImage uri={uri} resizeMode={resizeMode} layout={layout} style={style} fadeIn={fadeIn} />
  }
  return <Image image={loaderFor(uri)} resizeMode={resizeMode} recyclingKey={uri} layout={layout} style={style} />
}

function FadingImage({ uri, resizeMode, layout, style, fadeIn }: RemoteImageProps & { fadeIn: number }) {
  const view = useRef<ViewSpec | null>(null)
  const setView = useCallback((next: ViewSpec | null) => {
    view.current = next
  }, [])
  const resting = typeof style?.opacity === 'number' ? style.opacity : 1
  // Whether the image had still to arrive when this URL was first shown. It
  // holds for as long as the URL does, so the view is created clear and the
  // opacity in its style does not change under the fade.
  const waits = useMemo(() => !fetched.has(uri), [uri])
  const shown = useMemo(() => ({ ...style, opacity: waits ? 0 : resting }), [style, waits, resting])

  useLayoutEffect(() => {
    const image = view.current
    if (image === null || !waits) return
    // A view handed a new URL keeps the opacity the last one faded to.
    image.opacity = 0
    const seconds = fadeIn / 1000
    let cancelFrame: (() => void) | undefined
    let cancelSettle: (() => void) | undefined
    const show = () => {
      image.opacity = resting
    }
    const play = () => {
      // The bytes are in. The decoded image reaches the view a moment later,
      // so the fade waits a frame for it.
      cancelFrame = onNextFrame(() => {
        // Set outright once the fade should be over, in case it was cut short.
        cancelSettle = afterAnimation(seconds, show)
        image.animate(seconds, AnimationCurve.EaseInOut, show).startAnimation()
      })
    }
    let cancelWait: (() => void) | undefined
    if (fetched.has(uri)) play()
    else cancelWait = whenFetched(uri, play)
    return () => {
      cancelWait?.()
      cancelFrame?.()
      cancelSettle?.()
    }
  }, [uri, waits, resting, fadeIn])

  return (
    <Image
      ref={setView}
      image={loaderFor(uri)}
      resizeMode={resizeMode}
      recyclingKey={uri}
      layout={layout}
      style={shown}
    />
  )
}
