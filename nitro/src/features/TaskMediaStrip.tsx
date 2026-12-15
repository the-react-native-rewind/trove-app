// Ported from src/components/TaskMediaStrip.tsx.
//
// Changed:
// - NitroUI has no horizontal scrolling, so several items no longer page
//   sideways with dots. They share the frame as a wrapping row of tiles: up to
//   three across, and the frame keeps the height one item would have had.
// - Videos do not play in place. A video shows as a dark tile with a play
//   button and the word "Video", and a tap plays it full screen in the system
//   player (the app-local Media module).
// - The viewer shows one item at a time. Swipe sideways, or use the arrows,
//   to move between items; it does not slide between them.
// - `fullBleedMediaCorners` is now a NitroUI `style` fragment (`cornerRadius`
//   and `maskedCorners`) rather than four border radii.
// - An image fades in over 120ms once it has been fetched (RemoteImage's
//   `fadeIn`), where expo-image cross-faded when it had loaded.
//
// Dropped: lazy loading and priority hints on images, and accessibility
// labels.

import {
  GestureRecognizerState,
  PanGestureRecognizer,
  useSafeAreaInsets,
  View,
  type Corner,
  type ViewRef,
} from 'nitro-ui-renderer'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { Attachment } from '@/data/attachments'
import { media } from '@/platform/media'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'
import { Overlay } from '@/ui/Overlay'
import { Pressable } from '@/ui/Pressable'
import { RemoteImage } from '@/ui/RemoteImage'
import { Text } from '@/ui/Text'

/**
 * Full-bleed media keeps the card's top radius and a square bottom edge.
 * Spread it into a view's `style`, alongside `overflow: 'hidden'` in its
 * `layout` when the view has to clip its children.
 */
export const fullBleedMediaCorners: { cornerRadius: number; maskedCorners: Corner[] } = {
  cornerRadius: radii.card,
  maskedCorners: ['topLeft', 'topRight'],
}

const CARD_MAX_HEIGHT = 220
const CARD_RATIO = 0.62
const TILE_GAP = 2
const POSTER = '#2B2620'

/** Plays a video full screen in the system player. */
export function openVideo(url: string) {
  try {
    media.playVideo(url)
  } catch {
    // Left alone, like a tap that did nothing.
  }
}

/**
 * Full-bleed photos and videos. Several items share the frame as tiles.
 * Images are fetched once and cached. Videos show a poster and open outside
 * the app, so a long list never loads one.
 */
export function TaskMediaStrip({
  items,
  maxHeight = CARD_MAX_HEIGHT,
}: {
  items: Attachment[]
  maxHeight?: number
}) {
  const colors = useColors()
  const frame = useRef<ViewRef | null>(null)
  const [width, setWidth] = useState(0)
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  // NitroUI has no onLayout. Layout is solved before layout effects run, so
  // the frame can be read here after each render.
  useLayoutEffect(() => {
    const next = Math.round(frame.current?.getFrame().width ?? 0)
    setWidth((prev) => (prev === next ? prev : next))
  })

  if (items.length === 0) return null

  const height = width > 0 ? Math.min(maxHeight, Math.max(148, Math.round(width * CARD_RATIO))) : 176

  const columns = items.length <= 3 ? items.length : items.length === 4 ? 2 : 3
  const rows = Math.ceil(items.length / columns)
  const tileHeight = (height - TILE_GAP * (rows - 1)) / rows
  // A little under an even share, so the gaps fit and `flexGrow` takes up the
  // slack. A short last row stretches to the full width.
  const tileWidth: `${number}%` = columns === 1 ? '100%' : `${Math.floor(100 / columns) - 4}%`
  const single = items.length === 1

  return (
    <View
      ref={frame}
      layout={{
        width: '100%',
        height,
        overflow: 'hidden',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: TILE_GAP,
      }}
      style={{ background: colors.surfaceAlt, ...fullBleedMediaCorners }}
    >
      {items.map((item, index) => (
        <Pressable
          key={item.id}
          onPress={() => {
            if (item.media_type === 'video' && item.url) openVideo(item.url)
            else setOpenIndex(index)
          }}
          layout={{ width: tileWidth, flexGrow: 1, height: tileHeight, overflow: 'hidden' }}
          style={single ? fullBleedMediaCorners : undefined}
        >
          <MediaFrame item={item} rounded={single} compact={rows > 1} />
        </Pressable>
      ))}
      {openIndex != null ? (
        <MediaViewer items={items} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}
    </View>
  )
}

/** A dark tile with a play button, for a video or for media with no link yet. */
function Poster({
  size,
  label,
  rounded = false,
}: {
  /** Diameter of the play button. */
  size: number
  label?: string
  rounded?: boolean
}) {
  const colors = useColors()
  return (
    <View
      layout={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}
      style={{ background: POSTER, ...(rounded ? fullBleedMediaCorners : null) }}
    >
      <View
        layout={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
        style={{ background: colors.onMedia, cornerRadius: size / 2 }}
      >
        <Icon name="play" size={Math.round(size * 0.42)} color={POSTER} />
      </View>
      {label ? (
        <Text variant="meta" color={colors.onMedia}>
          {label}
        </Text>
      ) : null}
    </View>
  )
}

function MediaFrame({ item, rounded, compact }: { item: Attachment; rounded: boolean; compact: boolean }) {
  if (item.media_type === 'video' || !item.url) {
    return (
      <Poster
        size={compact ? 36 : 52}
        label={item.media_type === 'video' ? 'Video' : undefined}
        rounded={rounded}
      />
    )
  }
  return (
    <RemoteImage
      uri={item.url}
      layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }}
      style={rounded ? fullBleedMediaCorners : undefined}
      // The Expo image's `transition={120}`.
      fadeIn={120}
    />
  )
}

const SWIPE = 48

const roundButton = { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' } as const
const roundButtonStyle = { background: 'rgba(43, 38, 32, 0.55)', cornerRadius: 20 } as const

export function MediaViewer({
  items,
  initialIndex,
  onClose,
}: {
  items: Attachment[]
  initialIndex: number
  onClose: () => void
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const [page, setPage] = useState(() => Math.max(0, Math.min(initialIndex, items.length - 1)))
  const count = useRef(items.length)
  count.current = items.length

  const recognizers = useMemo(() => {
    const step = (delta: number) =>
      setPage((current) => Math.max(0, Math.min(count.current - 1, current + delta)))
    // A sideways swipe moves one item, as paging did.
    const pan = new PanGestureRecognizer()
    pan.onPan = (gesture, view) => {
      if (gesture.state !== GestureRecognizerState.Ended) return
      const { x, y } = gesture.translation(view)
      if (Math.abs(x) < SWIPE || Math.abs(x) < Math.abs(y)) return
      step(x < 0 ? 1 : -1)
    }
    return [pan]
  }, [])

  // Items can be removed while the viewer is open.
  const index = Math.min(page, items.length - 1)
  const item = items[index]

  return (
    <Overlay>
      <View
        gestureRecognizers={recognizers}
        layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center' }}
        style={{ background: '#1A1612' }}
      >
        {item === undefined ? null : item.media_type === 'video' ? (
          <Pressable
            feedback="none"
            disabled={!item.url}
            onPress={() => {
              if (item.url) openVideo(item.url)
            }}
            layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          >
            <Poster size={64} label="Video" />
          </Pressable>
        ) : item.url ? (
          <RemoteImage
            key={item.id}
            uri={item.url}
            resizeMode="contain"
            layout={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          />
        ) : null}

        {index > 0 ? (
          <View layout={{ position: 'absolute', top: 0, bottom: 0, left: spacing.sm, justifyContent: 'center' }}>
            <Pressable onPress={() => setPage(index - 1)} layout={roundButton} style={roundButtonStyle}>
              <Icon name="chevron-back" size={22} color={colors.onMedia} />
            </Pressable>
          </View>
        ) : null}
        {index < items.length - 1 ? (
          <View layout={{ position: 'absolute', top: 0, bottom: 0, right: spacing.sm, justifyContent: 'center' }}>
            <Pressable onPress={() => setPage(index + 1)} layout={roundButton} style={roundButtonStyle}>
              <Icon name="chevron-forward" size={22} color={colors.onMedia} />
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={onClose}
          layout={{ ...roundButton, position: 'absolute', right: spacing.lg, top: insets.top + spacing.sm }}
          style={roundButtonStyle}
        >
          <Icon name="close" size={26} color={colors.onMedia} />
        </Pressable>

        {items.length > 1 ? (
          <View
            isUserInteractionEnabled={false}
            layout={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: insets.bottom + spacing.lg,
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 5,
            }}
          >
            {items.map((entry, dot) => {
              const active = dot === index
              const size = active ? 7 : 6
              return (
                <View
                  key={entry.id}
                  layout={{ width: size, height: size }}
                  style={{
                    background: active ? colors.onMedia : 'rgba(251, 246, 236, 0.55)',
                    cornerRadius: size / 2,
                  }}
                />
              )
            })}
          </View>
        ) : null}
      </View>
    </Overlay>
  )
}
