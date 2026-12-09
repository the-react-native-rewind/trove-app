// Ported from src/components/TaskMedia.tsx.
//
// Changed: there is no video player in NitroUI 0.2.1. A video is a tile with
// a play icon and the word "Video", and a tap opens it outside the app. The
// "Add" tile has a solid border, since borders cannot be dashed.
//
// Dropped: accessibility labels.

import { View } from 'nitro-ui-renderer'
import { useState, type ComponentProps } from 'react'

import {
  type Attachment,
  pickMedia,
  useAddAttachment,
  useDeleteAttachment,
  useTaskAttachments,
} from '@/data/attachments'
import { alertDialog, confirmDialog } from '@/lib/dialog'
import { openURL } from '@/platform/linking'
import { colors, radii, spacing } from '@/theme/tokens'
import { Icon } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { RemoteImage } from '@/ui/RemoteImage'
import { Text } from '@/ui/Text'

import { FieldLabel } from './form'
import { MediaViewer } from './TaskMediaStrip'

type ViewProps = ComponentProps<typeof View>

const TILE = 104

const tileLayout: NonNullable<ViewProps['layout']> = {
  width: TILE,
  height: TILE,
  overflow: 'hidden',
  borderWidth: 1,
}
const tileStyle: NonNullable<ViewProps['style']> = {
  background: colors.surfaceAlt,
  borderColor: colors.hairline,
  cornerRadius: radii.card,
}

export function TaskMedia({
  taskId,
  spaceId,
  canWrite,
}: {
  taskId: string
  spaceId: string
  canWrite: boolean
}) {
  const { data: items = [] } = useTaskAttachments(taskId)
  const addAttachment = useAddAttachment(taskId, spaceId)
  const deleteAttachment = useDeleteAttachment(taskId)
  const [error, setError] = useState<string | null>(null)
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  async function pick() {
    setError(null)
    const picked = await pickMedia()
    if (!picked) return
    try {
      await addAttachment.mutateAsync(picked)
    } catch (e) {
      // Surface the reason inline as well as in the alert.
      const message = e instanceof Error ? e.message : 'That file could not be added.'
      setError(message)
      alertDialog('Upload failed', message)
    }
  }

  async function confirmDelete(item: Attachment) {
    if (!canWrite) return
    const remove = await confirmDialog({
      title: 'Remove media',
      message: 'Remove this from the task?',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (remove) deleteAttachment.mutate({ id: item.id, path: item.path })
  }

  return (
    <View layout={{ gap: spacing.sm }}>
      <FieldLabel>Media</FieldLabel>

      {items.length === 0 && !canWrite ? (
        <Text variant="meta" color={colors.inkFaint}>
          No photos or videos yet.
        </Text>
      ) : null}

      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {items.map((item, index) =>
          item.media_type === 'video' ? (
            <VideoTile key={item.id} url={item.url} onLongPress={() => void confirmDelete(item)} />
          ) : (
            <Pressable
              key={item.id}
              onPress={() => setOpenIndex(index)}
              onLongPress={() => void confirmDelete(item)}
              layout={tileLayout}
              style={tileStyle}
            >
              {item.url ? <RemoteImage uri={item.url} layout={{ width: '100%', height: '100%' }} /> : null}
            </Pressable>
          ),
        )}

        {canWrite ? (
          <Pressable
            onPress={() => void pick()}
            disabled={addAttachment.isPending}
            layout={{ ...tileLayout, alignItems: 'center', justifyContent: 'center', gap: 2 }}
            style={tileStyle}
          >
            <Icon name={addAttachment.isPending ? 'hourglass-outline' : 'add'} size={26} color={colors.brand} />
            <Text variant="meta" color={colors.brand}>
              {addAttachment.isPending ? 'Adding' : 'Add'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {openIndex != null ? (
        <MediaViewer items={items} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}

      {error ? (
        <Text variant="meta" color={colors.priorityHigh}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

/** A video cannot play in place, so the tile names what it is and opens it elsewhere. */
function VideoTile({ url, onLongPress }: { url: string | null; onLongPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        // A link the system cannot open is left alone, like a tap that did nothing.
        if (url) void openURL(url).catch(() => {})
      }}
      onLongPress={onLongPress}
      layout={{ ...tileLayout, alignItems: 'center', justifyContent: 'center', gap: 2 }}
      style={tileStyle}
    >
      <Icon name="play" size={26} color={colors.brand} />
      <Text variant="meta" color={colors.brand}>
        Video
      </Text>
    </Pressable>
  )
}
