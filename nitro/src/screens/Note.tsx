import { View } from 'nitro-ui-renderer'
import { useEffect, useRef, useState } from 'react'

import { Dialog } from 'app-dialog'

import { useDeleteNote, useNote, useUpdateNote } from '@/data/notes'
import { useSpaces } from '@/data/spaces'
import { confirmDialog } from '@/lib/dialog'
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, noteTitle } from '@/lib/notes'
import { canWrite } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Spinner } from '@/ui/Spinner'
import { StackScreen } from '@/ui/StackScreen'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

const AUTOSAVE_MS = 600

export function Note() {
  const colors = useColors()
  const { id } = useParams<'Note'>()
  const nav = useNav()
  const { data: note, isLoading } = useNote(id ?? '')
  const { data: spaces = [] } = useSpaces()
  const updateNote = useUpdateNote()
  const deleteNote = useDeleteNote()
  const writable = canWrite(spaces.find((space) => space.id === note?.spaceId)?.role)

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const inputRef = useRef({ title: '', body: '' })
  const savedRef = useRef({ title: '', body: '' })
  const noteIdRef = useRef<string | undefined>(undefined)
  const spaceIdRef = useRef<string | undefined>(undefined)
  const writableRef = useRef(false)
  const [loadedId, setLoadedId] = useState<string | undefined>(undefined)

  if (note && note.id !== loadedId) {
    setLoadedId(note.id)
    setTitle(note.title)
    setBody(note.body)
  }

  useEffect(() => {
    inputRef.current = { title, body }
    noteIdRef.current = note?.id
    spaceIdRef.current = note?.spaceId
    writableRef.current = writable
  }, [title, body, note?.id, note?.spaceId, writable])

  useEffect(() => {
    if (!note) return
    savedRef.current = { title: note.title, body: note.body }
  }, [note])

  function flush() {
    const noteId = noteIdRef.current
    const spaceId = spaceIdRef.current
    if (!noteId || !spaceId || !writableRef.current) return
    const nextTitle = inputRef.current.title.slice(0, NOTE_TITLE_MAX)
    const nextBody = inputRef.current.body.slice(0, NOTE_BODY_MAX)
    if (nextTitle === savedRef.current.title && nextBody === savedRef.current.body) return
    savedRef.current = { title: nextTitle, body: nextBody }
    updateNote.mutate(
      { id: noteId, spaceId, title: nextTitle, body: nextBody },
      { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t save that note' }) },
    )
  }

  useEffect(() => {
    if (!note || !writable) return
    const handle = setTimeout(flush, AUTOSAVE_MS)
    return () => clearTimeout(handle)
  }, [title, body, writable]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  async function onMenu() {
    if (!note || !writable) return
    const pressed = await Dialog.show(noteTitle(note.title), '', [
      { text: note.pinned ? 'Unpin' : 'Pin to top', style: 'default' },
      { text: 'Delete note', style: 'destructive' },
      { text: 'Cancel', style: 'cancel' },
    ])
    if (pressed === 0) {
      flush()
      updateNote.mutate(
        { id: note.id, spaceId: note.spaceId, pinned: !note.pinned },
        { onError: () => Toast.show({ type: 'error', text1: 'Couldn’t update that note' }) },
      )
      return
    }
    if (pressed !== 1) return
    const ok = await confirmDialog({
      title: 'Delete this note?',
      message: 'It leaves this circle for everyone.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    deleteNote.mutate(
      { id: note.id, spaceId: note.spaceId },
      {
        onSuccess: () => nav.back(),
        onError: () => Toast.show({ type: 'error', text1: 'Couldn’t delete that note' }),
      },
    )
  }

  if (isLoading) {
    return (
      <StackScreen title="Note">
        <View layout={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <Spinner />
        </View>
      </StackScreen>
    )
  }

  if (!note) {
    return (
      <StackScreen title="Note">
        <EmptyState icon="document-text-outline" title="That note is gone" body="It may have been deleted." />
      </StackScreen>
    )
  }

  return (
    <StackScreen
      title="Note"
      headerRight={
        writable ? (
          <Pressable onPress={() => void onMenu()} layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="ellipsis-horizontal" size={22} color={colors.ink} />
          </Pressable>
        ) : note.pinned ? (
          <Icon name="pin" size={18} color={colors.inkFaint} />
        ) : null
      }
    >
      <View layout={{ gap: spacing.md }}>
        {note.pinned ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name="pin" size={14} color={colors.inkFaint} />
            <Text variant="meta" color={colors.inkFaint}>
              Pinned
            </Text>
          </View>
        ) : null}
        <Input
          value={title}
          onChangeText={setTitle}
          placeholder="Title"
          editable={writable}
          maxLength={NOTE_TITLE_MAX}
          layout={{ minHeight: 40 }}
        />
        <Input
          value={body}
          onChangeText={setBody}
          placeholder={writable ? 'Write a note' : ''}
          editable={writable}
          multiline
          maxLength={NOTE_BODY_MAX}
          layout={{ minHeight: 280 }}
        />
      </View>
    </StackScreen>
  )
}
