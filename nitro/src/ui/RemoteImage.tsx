import { Image } from 'nitro-ui-renderer'
import { ImageLoader } from 'nitro-ui-renderer/hybrids'
import type { ComponentProps } from 'react'

type ImageProps = ComponentProps<typeof Image>

// One loader per URL, so every view of the same image shares one download
// and one decoded copy.
const loaders = new Map<string, ImageLoader>()

function loaderFor(uri: string): ImageLoader {
  let loader = loaders.get(uri)
  if (loader === undefined) {
    loader = new ImageLoader(async () => {
      const response = await fetch(uri)
      if (!response.ok) throw new Error(`Image request failed: ${response.status}`)
      return response.arrayBuffer()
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
}

/** An image fetched over HTTP. NitroUI's Image takes a loader rather than a URL. */
export function RemoteImage({ uri, resizeMode = 'cover', layout, style }: RemoteImageProps) {
  return <Image image={loaderFor(uri)} resizeMode={resizeMode} recyclingKey={uri} layout={layout} style={style} />
}
