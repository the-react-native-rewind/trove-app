import {
  List,
  ListDataSource,
  View,
  type EdgeInsets,
  type ListItem,
  type ListRenderers,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef } from 'react'

import { formatNoteTime, notePreview, noteTitle, type Note } from '@/lib/notes'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { EmptyState } from '@/ui/EmptyState'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

export const NOTES_EMPTY = {
  title: 'No notes yet',
  body: 'A note is a scratchpad for this circle. Pin one to keep it at the top.',
}

type Rows = {
  note: { note: Note }
  empty: { icon: IconName; title: string; body: string }
}

function NoteCard({ note, onOpen }: { note: Note; onOpen: (note: Note) => void }) {
  const colors = useColors()
  const preview = notePreview(note.body)
  return (
    <View layout={{ paddingBottom: spacing.sm }}>
      <Pressable
        onPress={() => onOpen(note)}
        layout={{ gap: spacing.xs, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderWidth: 1 }}
        style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {note.pinned ? <Icon name="pin" size={16} color={colors.inkFaint} /> : null}
          <Text variant="bodyMedium" numberOfLines={1} layout={{ flex: 1 }}>
            {noteTitle(note.title)}
          </Text>
          <Text variant="meta" color={colors.inkFaint}>
            {formatNoteTime(note.updatedAt)}
          </Text>
        </View>
        {preview ? (
          <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
            {preview}
          </Text>
        ) : (
          <Text variant="meta" color={colors.inkFaint}>
            Empty note
          </Text>
        )}
      </Pressable>
    </View>
  )
}

export function NotesPane({
  notes,
  isLoading,
  isError,
  refreshing,
  onRefresh,
  onOpen,
  contentPadding,
  onScroll,
  refreshOffset,
}: {
  notes: Note[]
  isLoading: boolean
  isError: boolean
  refreshing: boolean
  onRefresh: () => void
  onOpen: (note: Note) => void
  contentPadding?: Partial<EdgeInsets>
  onScroll?: (event: { contentOffset: { y: number } }) => void
  refreshOffset?: number
}) {
  const colors = useColors()
  const onOpenRef = useRef(onOpen)
  onOpenRef.current = onOpen

  const renderers = useMemo<ListRenderers<Rows>>(
    () => ({
      note: ({ item }) => <NoteCard note={item.data.note} onOpen={(note) => onOpenRef.current(note)} />,
      empty: ({ item }) => (
        <View layout={{ paddingVertical: spacing.xxl }}>
          <EmptyState icon={item.data.icon} title={item.data.title} body={item.data.body} />
        </View>
      ),
    }),
    [],
  )

  const source = useMemo(
    () =>
      new ListDataSource<Rows>({
        isContentEqualByType: {
          note: (a, b) => a.data.note === b.data.note,
          empty: (a, b) => a.data.icon === b.data.icon && a.data.title === b.data.title && a.data.body === b.data.body,
        },
      }),
    [],
  )
  useEffect(() => () => source.release(), [source])

  useEffect(() => {
    const items: ListItem<Rows>[] = notes.map((note) => ({
      type: 'note',
      key: note.id,
      data: { note },
    }))
    if (items.length === 0 && !isLoading) {
      items.push({
        type: 'empty',
        key: 'empty',
        data: isError
          ? { icon: 'cloud-offline-outline', title: 'Could not load notes', body: 'Pull to refresh and try again.' }
          : { icon: 'document-text-outline', ...NOTES_EMPTY },
      })
    }
    source.replaceData(items)
  }, [source, notes, isLoading, isError])

  return (
    <List
      dataSource={source}
      renderers={renderers}
      estimatedItemSize={88}
      contentPadding={contentPadding}
      refreshControl={{ refreshing, onRefresh, tintColor: colors.brand, progressViewOffset: refreshOffset }}
      onScroll={onScroll}
      showsVerticalScrollIndicator={false}
      layout={{ flex: 1 }}
    />
  )
}
