import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  type Attachment,
  pickMedia,
  useAddAttachment,
  useDeleteAttachment,
  useTaskAttachments,
} from '@/data/attachments';
import { alertDialog, confirmDialog } from '@/lib/dialog';
import { colors, radii, spacing } from '@/theme/tokens';
import { FieldLabel } from '../form';
import { MediaViewer } from '../TaskMediaStrip';
import { Text } from '../ui/Text';

/**
 * Media in the side panel: each photo fills the panel width at its own
 * shape (a square stays square), with the add button underneath.
 */
export function PanelMedia({
  taskId,
  spaceId,
  canWrite,
}: {
  taskId: string;
  spaceId: string;
  canWrite: boolean;
}) {
  const { data: items = [] } = useTaskAttachments(taskId);
  const addAttachment = useAddAttachment(taskId, spaceId);
  const deleteAttachment = useDeleteAttachment(taskId);
  const [error, setError] = useState<string | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  async function pick() {
    setError(null);
    const picked = await pickMedia();
    if (!picked) return;
    try {
      await addAttachment.mutateAsync(picked);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'That file could not be added.';
      setError(message);
      alertDialog('Upload failed', message);
    }
  }

  async function remove(item: Attachment) {
    const ok = await confirmDialog({
      title: 'Remove media',
      message: 'Remove this from the task?',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (ok) deleteAttachment.mutate({ id: item.id, path: item.path });
  }

  return (
    <View style={styles.wrap}>
      <FieldLabel>Media</FieldLabel>
      {items.length === 0 && !canWrite ? (
        <Text variant="meta" color={colors.inkFaint}>
          No photos or videos yet.
        </Text>
      ) : null}

      {items.map((item, index) => (
        <View key={item.id}>
          {item.media_type === 'video' ? (
            <PanelVideo url={item.url} onPress={() => setOpenIndex(index)} />
          ) : (
            <PanelImage url={item.url} onPress={() => setOpenIndex(index)} />
          )}
          {canWrite ? (
            <Pressable
              onPress={() => remove(item)}
              accessibilityRole="button"
              accessibilityLabel="Remove media"
              hitSlop={6}
              style={styles.remove}
            >
              <Ionicons name="trash-outline" size={15} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      ))}

      {canWrite ? (
        <Pressable
          onPress={pick}
          disabled={addAttachment.isPending}
          accessibilityRole="button"
          accessibilityLabel="Add photo or video"
          style={styles.add}
        >
          <Ionicons
            name={addAttachment.isPending ? 'hourglass-outline' : 'add'}
            size={20}
            color={colors.brand}
          />
          <Text variant="bodyMedium" color={colors.brand}>
            {addAttachment.isPending ? 'Adding…' : 'Add photo or video'}
          </Text>
        </Pressable>
      ) : null}

      {error ? (
        <Text variant="meta" color={colors.priorityHigh}>
          {error}
        </Text>
      ) : null}

      {openIndex != null ? (
        <MediaViewer items={items} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}
    </View>
  );
}

function PanelImage({ url, onPress }: { url: string | null; onPress: () => void }) {
  // Until the photo loads its shape is unknown, so hold a 4:3 space.
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
      <View style={[styles.frame, { aspectRatio: ratio }]}>
        {url ? (
          <Image
            source={{ uri: url }}
            style={styles.fill}
            contentFit="cover"
            onLoad={(event) => {
              const { width, height } = event.source;
              if (width > 0 && height > 0) setRatio(width / height);
            }}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

function PanelVideo({ url, onPress }: { url: string | null; onPress: () => void }) {
  const player = useVideoPlayer(url ?? '', (p) => {
    p.loop = true;
  });
  return (
    <Pressable onPress={onPress}>
      <View style={[styles.frame, { aspectRatio: 16 / 9 }]}>
        <VideoView style={styles.fill} player={player} nativeControls contentFit="cover" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  frame: {
    width: '100%',
    borderRadius: radii.button,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  fill: { width: '100%', height: '100%' },
  remove: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(28, 24, 18, 0.55)',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 44,
    borderRadius: radii.button,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
});
