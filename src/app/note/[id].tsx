import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { EmptyState } from '@/components/ui/EmptyState';
import { StackScreen } from '@/components/ui/StackScreen';
import { Text } from '@/components/ui/Text';
import { useDeleteNote, useNote, useUpdateNote } from '@/data/notes';
import { useSpaces } from '@/data/spaces';
import { confirmDialog } from '@/lib/dialog';
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, noteTitle } from '@/lib/notes';
import { canWrite } from '@/lib/types';
import { colors, spacing } from '@/theme/tokens';

const AUTOSAVE_MS = 600;

export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: note, isLoading } = useNote(id ?? '');
  const { data: spaces = [] } = useSpaces();
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();
  const writable = canWrite(spaces.find((space) => space.id === note?.spaceId)?.role);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const inputRef = useRef({ title: '', body: '' });
  const savedRef = useRef({ title: '', body: '' });
  const noteIdRef = useRef<string | undefined>(undefined);
  const spaceIdRef = useRef<string | undefined>(undefined);
  const writableRef = useRef(false);
  const [loadedId, setLoadedId] = useState<string | undefined>(undefined);

  if (note && note.id !== loadedId) {
    setLoadedId(note.id);
    setTitle(note.title);
    setBody(note.body);
  }

  useEffect(() => {
    inputRef.current = { title, body };
    noteIdRef.current = note?.id;
    spaceIdRef.current = note?.spaceId;
    writableRef.current = writable;
  }, [title, body, note?.id, note?.spaceId, writable]);

  useEffect(() => {
    if (!note) return;
    savedRef.current = { title: note.title, body: note.body };
  }, [note]);

  function flush() {
    const noteId = noteIdRef.current;
    const spaceId = spaceIdRef.current;
    if (!noteId || !spaceId || !writableRef.current) return;
    const nextTitle = inputRef.current.title.slice(0, NOTE_TITLE_MAX);
    const nextBody = inputRef.current.body.slice(0, NOTE_BODY_MAX);
    if (nextTitle === savedRef.current.title && nextBody === savedRef.current.body) return;
    savedRef.current = { title: nextTitle, body: nextBody };
    updateNote.mutate(
      { id: noteId, spaceId, title: nextTitle, body: nextBody },
      { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t save that note' }) },
    );
  }

  useEffect(() => {
    if (!note || !writable) return;
    const handle = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(handle);
  }, [title, body, writable]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function onDelete() {
    if (!note) return;
    const ok = await confirmDialog({
      title: 'Delete this note?',
      message: 'It leaves this circle for everyone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    flush();
    deleteNote.mutate(
      { id: note.id, spaceId: note.spaceId },
      {
        onSuccess: () => router.back(),
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t delete that note' }),
      },
    );
  }

  function onPin() {
    if (!note || !writable) return;
    flush();
    updateNote.mutate(
      { id: note.id, spaceId: note.spaceId, pinned: !note.pinned },
      { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t update that note' }) },
    );
  }

  function onMenu() {
    if (!note || !writable) return;
    if (Platform.OS === 'web') {
      const pin = window.confirm(note.pinned ? 'Unpin this note?' : 'Pin this note to the top?');
      if (pin) onPin();
      return;
    }
    Alert.alert(noteTitle(note.title), undefined, [
      { text: note.pinned ? 'Unpin' : 'Pin to top', onPress: onPin },
      { text: 'Delete note', style: 'destructive', onPress: () => void onDelete() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  if (isLoading) {
    return (
      <StackScreen title="Note">
        <View style={styles.center}>
          <ActivityIndicator color={colors.brand} />
        </View>
      </StackScreen>
    );
  }

  if (!note) {
    return (
      <StackScreen title="Note">
        <EmptyState icon="document-text-outline" title="That note is gone" body="It may have been deleted." />
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title="Note"
      headerRight={
        writable ? (
          <View style={styles.headerActions}>
            {Platform.OS === 'web' ? (
              <>
                <Pressable onPress={onPin} accessibilityRole="button" accessibilityLabel={note.pinned ? 'Unpin' : 'Pin to top'}>
                  <Ionicons name={note.pinned ? 'pin' : 'pin-outline'} size={22} color={colors.ink} />
                </Pressable>
                <Pressable onPress={() => void onDelete()} accessibilityRole="button" accessibilityLabel="Delete note">
                  <Ionicons name="trash-outline" size={22} color={colors.ink} />
                </Pressable>
              </>
            ) : (
              <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Note actions" hitSlop={10}>
                <Ionicons name="ellipsis-horizontal" size={22} color={colors.ink} />
              </Pressable>
            )}
          </View>
        ) : note.pinned ? (
          <Ionicons name="pin" size={18} color={colors.inkFaint} />
        ) : null
      }
    >
      <View style={styles.body}>
        {note.pinned ? (
          <View style={styles.pinned}>
            <Ionicons name="pin" size={14} color={colors.inkFaint} />
            <Text variant="meta" color={colors.inkFaint}>
              Pinned
            </Text>
          </View>
        ) : null}
        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={flush}
          placeholder="Title"
          placeholderTextColor={colors.inkFaint}
          editable={writable}
          maxLength={NOTE_TITLE_MAX}
          style={styles.title}
        />
        <TextInput
          value={body}
          onChangeText={setBody}
          onBlur={flush}
          placeholder={writable ? 'Write a note' : ''}
          placeholderTextColor={colors.inkFaint}
          editable={writable}
          multiline
          maxLength={NOTE_BODY_MAX}
          textAlignVertical="top"
          style={styles.noteBody}
        />
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: spacing.xl, alignItems: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 8 },
  body: { gap: spacing.md },
  pinned: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: {
    fontSize: 22,
    color: colors.ink,
    paddingVertical: spacing.sm,
  },
  noteBody: {
    minHeight: 280,
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
  },
});
