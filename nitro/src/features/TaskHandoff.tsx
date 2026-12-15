// Ported from ../src/components/TaskHandoff.tsx.
//
// Changed for NitroUI:
// - HandoffNoteLine: text cannot nest, so the name and the note are two texts
//   side by side. The note wraps in its own column beside the name rather than
//   flowing back under it.
// - Note inputs have a fixed height (NitroUI inputs do not grow with their
//   text) and take the kit's default text style.
// - The microphone stays hidden: `useDictation` reports dictation unavailable.

import { View } from 'nitro-ui-renderer'
import { useRef, useState } from 'react'

import {
  useAgentLog,
  useDeleteAgentLogEntry,
  useEditHandoffNote,
  useTaskHandoffs,
  type AgentLogRow,
} from '@/data/tasks'
import { MarkdownNotes } from '@/features/MarkdownNotes'
import { useDictation } from '@/hooks/useDictation'
import { confirmDialog } from '@/lib/dialog'
import { formatHandoffAge, handoffStatusLabel, type HandoffStatus, type TaskHandoff } from '@/lib/handoff'
import { radii, resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { FadeSheet } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

export type HandoffMember = {
  id: string
  name: string
  avatarUrl: string | null
}

const NOTE_LIMIT = 2000

export function HandoffNoteLine({
  name,
  avatarUrl,
  note,
  accent,
}: {
  name: string
  avatarUrl?: string | null
  note: string
  accent?: string | null
}) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
      <View layout={{ width: 2, alignSelf: 'stretch' }} style={{ background: resolveAccent(accent), cornerRadius: 1 }} />
      <Avatar name={name} uri={avatarUrl} size={16} />
      <View layout={{ flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
        <Text
          variant="meta"
          font="HankenGrotesk_600SemiBold"
          color={colors.ink}
          numberOfLines={1}
          layout={{ flexShrink: 0, maxWidth: '45%' }}
        >
          {name}:
        </Text>
        <Text variant="meta" color={colors.inkSoft} numberOfLines={2} layout={{ flex: 1 }}>
          {note}
        </Text>
      </View>
    </View>
  )
}

/** A bordered multi-line note field. */
function NoteInput({
  value,
  onChangeText,
  placeholder,
}: {
  value: string
  onChangeText: (value: string) => void
  placeholder?: string
}) {
  const colors = useColors()
  return (
    <View
      layout={{ flex: 1, borderWidth: 1, paddingHorizontal: spacing.md }}
      style={{ borderColor: colors.hairline, cornerRadius: radii.card }}
    >
      <Input
        value={value}
        onChangeText={(next) => onChangeText(next.slice(0, NOTE_LIMIT))}
        placeholder={placeholder}
        multiline
        maxLength={NOTE_LIMIT}
        layout={{ height: 88, paddingVertical: spacing.md }}
      />
    </View>
  )
}

export function HandoffSheet({
  members,
  currentStatus,
  busy,
  onClose,
  onSubmit,
}: {
  members: HandoffMember[]
  currentStatus: string
  busy?: boolean
  onClose: () => void
  onSubmit: (input: {
    toUserId: string
    toName: string
    toAvatarUrl: string | null
    status: HandoffStatus
    note: string | null
  }) => Promise<void> | void
}) {
  const colors = useColors()
  const only = members.length === 1 ? (members[0] ?? null) : null
  const [person, setPerson] = useState<HandoffMember | null>(only)
  const [step, setStep] = useState<'person' | 'status' | 'note'>(only ? 'status' : 'person')
  const [status, setStatus] = useState<HandoffStatus>(currentStatus === 'in_progress' ? 'in_progress' : 'todo')
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(true)
  const dictationBase = useRef('')
  const dictation = useDictation((transcript) => {
    const base = dictationBase.current
    const joiner = base && !base.endsWith(' ') ? ' ' : ''
    setNote((base + joiner + transcript).slice(0, NOTE_LIMIT))
  })

  function chooseStatus(next: HandoffStatus) {
    setStatus(next)
    setStep('note')
  }

  async function finish(skip: boolean) {
    if (!person) return
    const trimmed = skip ? '' : note.trim()
    await onSubmit({
      toUserId: person.id,
      toName: person.name,
      toAvatarUrl: person.avatarUrl,
      status,
      note: trimmed || null,
    })
  }

  return (
    // A centred card on every screen size, as in the Expo app, as wide as the
    // window allows.
    <FadeSheet visible={open} wide wideMaxWidth={null} scroll onClose={() => setOpen(false)} onClosed={onClose}>
      <View layout={{ padding: spacing.lg, gap: spacing.md }} style={{ background: colors.surface, cornerRadius: radii.card }}>
        <Text variant="bodyMedium">Hand off</Text>
        {step === 'person' ? (
          <View layout={{ gap: spacing.sm }}>
            {members.map((member) => (
              <Pressable
                key={member.id}
                onPress={() => {
                  setPerson(member)
                  setStep('status')
                }}
                layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm }}
              >
                <Avatar name={member.name} uri={member.avatarUrl} size={28} />
                <Text variant="bodyMedium">Hand to {member.name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {step === 'status' && person ? (
          <View layout={{ gap: spacing.sm }}>
            <Text variant="bodyMedium">Hand to {person.name}</Text>
            <Text variant="meta" color={colors.inkSoft}>
              Is this in progress?
            </Text>
            <Button
              label="Yes, in progress"
              variant={status === 'in_progress' ? 'primary' : 'secondary'}
              size="md"
              onPress={() => chooseStatus('in_progress')}
            />
            <Button
              label="Not started"
              variant={status === 'todo' ? 'primary' : 'secondary'}
              size="md"
              onPress={() => chooseStatus('todo')}
            />
            {members.length > 1 ? (
              <Button label="Back" variant="ghost" size="md" onPress={() => setStep('person')} />
            ) : null}
          </View>
        ) : null}
        {step === 'note' && person ? (
          <View layout={{ gap: spacing.sm }}>
            <Text variant="meta" color={colors.inkSoft}>
              Hand to {person.name} · {handoffStatusLabel(status)}
            </Text>
            <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <NoteInput value={note} onChangeText={setNote} placeholder="e.g. Half done, waiting on the plumber" />
              {dictation.available ? (
                <Pressable
                  onPress={() => {
                    if (dictation.listening) dictation.stop()
                    else {
                      dictationBase.current = note
                      void dictation.start()
                    }
                  }}
                  layout={{ padding: spacing.sm }}
                >
                  <Icon name={dictation.listening ? 'stop' : 'mic-outline'} size={18} color={colors.inkSoft} />
                </Pressable>
              ) : null}
            </View>
            <Button label="Hand off" loading={busy} onPress={() => void finish(false)} />
            <Button
              label="Skip note"
              variant="secondary"
              size="md"
              disabled={busy}
              onPress={() => void finish(true)}
            />
            <Button label="Back" variant="ghost" size="md" onPress={() => setStep('status')} />
          </View>
        ) : null}
      </View>
    </FadeSheet>
  )
}

export function TaskHandoffBlock({
  taskId,
  userId,
  fallback,
}: {
  taskId: string
  userId: string | null
  fallback: TaskHandoff | null
}) {
  const colors = useColors()
  const { data: handoffs = [] } = useTaskHandoffs(taskId)
  const edit = useEditHandoffNote()
  const [openEarlier, setOpenEarlier] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const latest = handoffs[0] ?? fallback
  if (!latest) return null
  const earlier = handoffs.slice(1)
  const name = latest.from_name ?? 'Former member'
  const age = formatHandoffAge(latest.created_at)
  const canEdit = userId != null && latest.from_user_id === userId

  return (
    <View layout={{ gap: spacing.sm }}>
      <Text variant="meta" color={colors.inkSoft}>
        Handed over by {name}
        {age ? ` · ${age}` : ''} · {handoffStatusLabel(latest.status)}
      </Text>
      {editing ? (
        <View layout={{ gap: spacing.sm }}>
          <View layout={{ flexDirection: 'row' }}>
            <NoteInput value={draft} onChangeText={setDraft} />
          </View>
          <Button
            label="Save note"
            size="md"
            loading={edit.isPending}
            onPress={() => {
              edit.mutate({ taskId, handoffId: latest.id, note: draft }, { onSuccess: () => setEditing(false) })
            }}
          />
        </View>
      ) : latest.note ? (
        <MarkdownNotes markdown={latest.note} />
      ) : null}
      {canEdit && !editing ? (
        <View layout={{ flexDirection: 'row' }}>
          <Text
            variant="meta"
            color={colors.brandDeep}
            onPress={() => {
              setDraft(latest.note ?? '')
              setEditing(true)
            }}
          >
            Edit note
          </Text>
        </View>
      ) : null}
      {earlier.length > 0 ? (
        <View layout={{ gap: spacing.sm }}>
          <View layout={{ flexDirection: 'row' }}>
            <Text variant="meta" color={colors.inkSoft} onPress={() => setOpenEarlier((value) => !value)}>
              {openEarlier ? 'Hide earlier handoffs' : `Earlier handoffs (${earlier.length})`}
            </Text>
          </View>
          {openEarlier ? earlier.map((handoff) => <EarlierHandoff key={handoff.id} handoff={handoff} />) : null}
        </View>
      ) : null}
    </View>
  )
}

function EarlierHandoff({ handoff }: { handoff: TaskHandoff }) {
  const colors = useColors()
  const name = handoff.from_name ?? 'Former member'
  const age = formatHandoffAge(handoff.created_at)
  return (
    <View layout={{ gap: spacing.xs, paddingLeft: spacing.sm }}>
      <Text variant="meta" color={colors.inkFaint}>
        {name}
        {age ? ` · ${age}` : ''} · {handoffStatusLabel(handoff.status)}
      </Text>
      {handoff.note ? <MarkdownNotes markdown={handoff.note} /> : null}
    </View>
  )
}

export function AgentLogSection({
  taskId,
  userId,
  canModerate,
}: {
  taskId: string
  userId: string | null
  canModerate: boolean
}) {
  const colors = useColors()
  const { data: entries = [] } = useAgentLog(taskId)
  const remove = useDeleteAgentLogEntry()
  const [expanded, setExpanded] = useState(false)
  if (entries.length === 0) return null
  const visible = expanded ? entries : entries.slice(0, 3)
  return (
    <View layout={{ gap: spacing.sm }}>
      <Text variant="bodyMedium">Agent log</Text>
      {visible.map((entry) => (
        <AgentLogRowView
          key={entry.id}
          entry={entry}
          canDelete={canModerate || (userId != null && entry.author_id === userId)}
          onDelete={() => {
            void confirmDialog({
              title: 'Delete this log entry?',
              confirmLabel: 'Delete',
              destructive: true,
            }).then((ok) => {
              if (ok) remove.mutate({ taskId, entryId: entry.id })
            })
          }}
        />
      ))}
      {entries.length > 3 ? (
        <View layout={{ flexDirection: 'row' }}>
          <Text variant="meta" color={colors.inkSoft} onPress={() => setExpanded((value) => !value)}>
            {expanded ? 'Show less' : `Show all (${entries.length})`}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

function AgentLogRowView({
  entry,
  canDelete,
  onDelete,
}: {
  entry: AgentLogRow
  canDelete: boolean
  onDelete: () => void
}) {
  const colors = useColors()
  const name = entry.author?.display_name ?? 'Former member'
  const age = formatHandoffAge(entry.created_at)
  return (
    // Hold to delete. Nothing happens on a tap, so the row does not dim.
    <Pressable onLongPress={canDelete ? onDelete : undefined} feedback="none">
      <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Avatar name={name} uri={entry.author?.avatar_url} size={28} />
        <View layout={{ flex: 1, gap: spacing.xs }}>
          <Text variant="meta" color={colors.inkSoft}>
            {name}
            {age ? ` · ${age}` : ''}
          </Text>
          <MarkdownNotes markdown={entry.body} />
        </View>
      </View>
    </Pressable>
  )
}
