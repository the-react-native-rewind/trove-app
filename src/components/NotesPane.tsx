import { Ionicons } from '@expo/vector-icons';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { formatNoteTime, notePreview, noteTitle, type Note } from '@/lib/notes';
import { colors, radii, spacing } from '@/theme/tokens';
import { EmptyState } from './ui/EmptyState';
import { Text } from './ui/Text';

export const NOTES_EMPTY = {
  title: 'No notes yet',
  body: 'A note is a scratchpad for this circle. Pin one to keep it at the top.',
};

export function NotesPane({
  notes,
  isLoading,
  isError,
  refreshing,
  onRefresh,
  onOpen,
  contentContainerStyle,
  onScroll,
}: {
  notes: Note[];
  isLoading: boolean;
  isError: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (note: Note) => void;
  contentContainerStyle?: object;
  onScroll?: Animated.FlatList<Note>['props']['onScroll'];
}) {
  const empty = isLoading ? null : isError ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Could not load notes"
      body="Pull to refresh and try again."
    />
  ) : (
    <EmptyState icon="document-text-outline" {...NOTES_EMPTY} />
  );

  return (
    <Animated.FlatList
      data={notes}
      keyExtractor={(item) => item.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={styles.flex}
      contentContainerStyle={[contentContainerStyle, styles.list]}
      ListEmptyComponent={empty}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
      }
      renderItem={({ item }) => <NoteCard note={item} onPress={() => onOpen(item)} />}
    />
  );
}

function NoteCard({ note, onPress }: { note: Note; onPress: () => void }) {
  const preview = notePreview(note.body);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={noteTitle(note.title)}
      style={styles.card}
    >
      <View style={styles.head}>
        {note.pinned ? <Ionicons name="pin" size={16} color={colors.inkFaint} /> : null}
        <Text variant="bodyMedium" numberOfLines={1} style={styles.title}>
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
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  card: {
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
});
