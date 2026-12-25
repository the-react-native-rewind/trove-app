// Ported from src/components/Substeps.tsx.
//
// Changed for NitroUI:
// - Inputs report no blur, so a title or instruction is saved after a short
//   pause in typing, again when Done is pressed, and when the step is closed.
// - Videos in a step use TaskMediaStrip: a poster that plays full screen.
// - The "Add" media tile has a solid border, since borders cannot be dashed.
//
// Dropped: accessibility labels.

import { View } from 'nitro-ui-renderer'
import { useEffect, useRef, useState } from 'react'

import { pickMedia, type Attachment } from '@/data/attachments'
import {
  useAddSubstep,
  useAddSubstepMedia,
  useDeleteSubstep,
  useDeleteSubstepMedia,
  useEditSubstep,
  useMoveSubstep,
  useSubsteps,
  useToggleSubstep,
} from '@/data/substeps'
import { confirmDialog } from '@/lib/dialog'
import {
  allSubstepsDone,
  hasSubstepDetail,
  positionAfterMove,
  substepProgressLabel,
  type Substep,
  type SubstepCounts,
} from '@/lib/substeps'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Icon, type IconName } from '@/ui/Icon'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { RemoteImage } from '@/ui/RemoteImage'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

import { FieldLabel } from './form'
import { TaskMediaStrip } from './TaskMediaStrip'

/** Debounce for title/instruction autosave — long enough to avoid a write per keystroke. */
const AUTOSAVE_MS = 600

function oops(text1: string) {
  Toast.show({ type: 'error', text1, text2: 'Please try again.' })
}

/** "2/5 steps" on a card, plus the next open step. Renders nothing when the action has no sub-steps. */
export function SubstepProgress({
  task,
  iconSize = 13,
}: {
  task: SubstepCounts
  iconSize?: number
}) {
  const colors = useColors()
  const label = substepProgressLabel(task)
  if (!label) return null
  const complete = allSubstepsDone(task)
  const nextTitle = complete ? null : task.next_substep_title?.trim() || null
  const ink = complete ? colors.brand : colors.inkFaint
  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        maxWidth: '100%',
        ...(nextTitle ? { flexShrink: 1, minWidth: 0 } : {}),
      }}
    >
      <Icon name={complete ? 'checkbox' : 'checkbox-outline'} size={iconSize} color={ink} />
      <Text variant="meta" color={complete ? colors.brand : colors.inkSoft} layout={{ flexShrink: 0 }}>
        {label}
      </Text>
      {nextTitle ? (
        <Text
          variant="meta"
          color={colors.inkSoft}
          numberOfLines={1}
          layout={{ flexShrink: 1, minWidth: 0 }}
        >
          · {nextTitle}
        </Text>
      ) : null}
    </View>
  )
}

/**
 * The sub-steps of one action, on the task page. A plain step is one line.
 * Tapping a step opens it to show its instruction and photos or videos;
 * writers can edit, reorder and delete it there.
 */
export function SubstepsSection({
  taskId,
  spaceId,
  writable,
}: {
  taskId: string
  spaceId: string
  writable: boolean
}) {
  const colors = useColors()
  const { data: steps = [], isLoading, isError } = useSubsteps(taskId)
  const addStep = useAddSubstep(taskId, spaceId)
  const toggle = useToggleSubstep(taskId)
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const done = steps.filter((step) => step.done).length

  function add() {
    const title = draft.trim()
    if (!title) return
    setDraft('')
    addStep.mutate({ title }, { onError: () => oops('Couldn’t add that sub-step') })
  }

  return (
    <View layout={{ gap: spacing.xs }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FieldLabel>Sub-steps</FieldLabel>
        {steps.length > 0 ? (
          <Text variant="meta" color={colors.inkFaint}>
            {done}/{steps.length}
          </Text>
        ) : null}
      </View>

      {isLoading ? (
        <View layout={{ alignSelf: 'flex-start', paddingVertical: spacing.xs }}>
          <Spinner color={colors.brand} />
        </View>
      ) : null}

      {isError ? (
        <Text variant="meta" color={colors.inkFaint}>
          Couldn’t load sub-steps.
        </Text>
      ) : null}

      {!isLoading && !isError && steps.length === 0 && !writable ? (
        <Text variant="meta" color={colors.inkFaint}>
          No sub-steps.
        </Text>
      ) : null}

      {steps.map((step, index) => (
        <SubstepRow
          key={step.id}
          step={step}
          index={index}
          steps={steps}
          taskId={taskId}
          spaceId={spaceId}
          writable={writable}
          open={openId === step.id}
          onToggleOpen={() => setOpenId((current) => (current === step.id ? null : step.id))}
          onToggleDone={() =>
            toggle.mutate(
              { id: step.id, done: !step.done },
              { onError: () => oops('Couldn’t update that sub-step') },
            )
          }
        />
      ))}

      {writable && !isError ? (
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.xs,
          }}
        >
          <Icon name="add" size={20} color={colors.inkFaint} />
          <Input
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            blurOnSubmit={false}
            placeholder="Add a sub-step"
            returnKeyType="done"
            layout={{ flex: 1, height: 40 }}
          />
          {draft.trim() ? (
            <Pressable onPress={add} layout={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.xs }}>
              <Text variant="meta" color={colors.brandDeep}>
                Add
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

function SubstepRow({
  step,
  index,
  steps,
  taskId,
  spaceId,
  writable,
  open,
  onToggleOpen,
  onToggleDone,
}: {
  step: Substep
  index: number
  steps: Substep[]
  taskId: string
  spaceId: string
  writable: boolean
  open: boolean
  onToggleOpen: () => void
  onToggleDone: () => void
}) {
  const colors = useColors()
  const detail = hasSubstepDetail(step)
  const expandable = detail || writable
  const photos = step.media.filter((item) => item.media_type === 'image').length
  const videos = step.media.length - photos

  return (
    <View
      layout={{
        borderWidth: open ? 1 : 0,
        marginVertical: open ? spacing.xs : 0,
        overflow: 'hidden',
      }}
      style={{
        cornerRadius: radii.button,
        background: open ? colors.surfaceAlt : undefined,
        borderColor: open ? colors.hairline : undefined,
      }}
    >
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingVertical: 6,
          paddingHorizontal: spacing.xs,
        }}
      >
        <Pressable onPress={onToggleDone} disabled={!writable} layout={{ padding: 2 }}>
          <Icon
            name={step.done ? 'checkmark-circle' : 'ellipse-outline'}
            size={22}
            color={step.done ? colors.brand : colors.inkFaint}
          />
        </Pressable>
        <Pressable
          onPress={expandable ? onToggleOpen : writable ? onToggleDone : undefined}
          disabled={!expandable && !writable}
          layout={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: 28,
          }}
        >
          <Text
            variant="body"
            color={step.done ? colors.inkFaint : colors.ink}
            strikethrough={step.done}
            numberOfLines={open ? undefined : 2}
            layout={{ flex: 1 }}
          >
            {step.title}
          </Text>
          {!open && step.instruction ? (
            <Icon name="document-text-outline" size={14} color={colors.inkFaint} />
          ) : null}
          {!open && photos > 0 ? <MediaCount icon="image-outline" count={photos} /> : null}
          {!open && videos > 0 ? <MediaCount icon="videocam-outline" count={videos} /> : null}
          {detail || open ? (
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.inkFaint} />
          ) : null}
        </Pressable>
      </View>

      {open ? (
        <SubstepDetail
          step={step}
          index={index}
          steps={steps}
          taskId={taskId}
          spaceId={spaceId}
          writable={writable}
        />
      ) : null}
    </View>
  )
}

function MediaCount({ icon, count }: { icon: IconName; count: number }) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Icon name={icon} size={14} color={colors.inkFaint} />
      {count > 1 ? (
        <Text variant="meta" color={colors.inkFaint}>
          {count}
        </Text>
      ) : null}
    </View>
  )
}

function SubstepDetail({
  step,
  index,
  steps,
  taskId,
  spaceId,
  writable,
}: {
  step: Substep
  index: number
  steps: Substep[]
  taskId: string
  spaceId: string
  writable: boolean
}) {
  const colors = useColors()
  const edit = useEditSubstep(taskId)
  const move = useMoveSubstep(taskId)
  const remove = useDeleteSubstep(taskId)
  const addMedia = useAddSubstepMedia(taskId, spaceId)
  const removeMedia = useDeleteSubstepMedia(taskId)
  const [editing, setEditing] = useState(writable && !hasSubstepDetail(step))
  const [title, setTitle] = useState(step.title)
  const [instruction, setInstruction] = useState(step.instruction ?? '')

  const draftRef = useRef({ title: step.title, instruction: step.instruction ?? '' })
  const savedRef = useRef({ title: step.title, instruction: step.instruction ?? null })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const gone = useRef(false)
  const editRef = useRef(edit)
  editRef.current = edit

  useEffect(() => {
    draftRef.current = { title, instruction }
  }, [title, instruction])

  useEffect(() => {
    savedRef.current = { title: step.title, instruction: step.instruction ?? null }
  }, [step.title, step.instruction])

  function startEditing() {
    setTitle(step.title)
    setInstruction(step.instruction ?? '')
    setEditing(true)
  }

  const media: Attachment[] = step.media.map((item) => ({
    id: item.id,
    path: item.path,
    media_type: item.media_type,
    url: item.url,
  }))

  function save() {
    const nextTitle = draftRef.current.title
    const nextInstruction = draftRef.current.instruction
    const patch: { id: string; title?: string; instruction?: string | null } = { id: step.id }
    if (nextTitle.trim() && nextTitle.trim() !== savedRef.current.title) patch.title = nextTitle
    if ((nextInstruction.trim() || null) !== (savedRef.current.instruction ?? null)) {
      patch.instruction = nextInstruction
    }
    if (patch.title === undefined && patch.instruction === undefined) return
    if (patch.title !== undefined) savedRef.current.title = patch.title.trim()
    if (patch.instruction !== undefined) {
      savedRef.current.instruction = patch.instruction?.trim() || null
    }
    editRef.current.mutate(patch, { onError: () => oops('Couldn’t save that sub-step') })
  }

  function scheduleSave() {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = undefined
      save()
    }, AUTOSAVE_MS)
  }

  function flush() {
    if (timer.current !== undefined) {
      clearTimeout(timer.current)
      timer.current = undefined
    }
    save()
  }

  useEffect(() => {
    return () => {
      if (timer.current !== undefined) clearTimeout(timer.current)
      if (!gone.current) save()
    }
    // Flush whatever is still unsaved when the editor goes away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function shift(direction: -1 | 1) {
    flush()
    const position = positionAfterMove(steps, index, direction)
    if (position === null) return
    move.mutate({ id: step.id, position }, { onError: () => oops('Couldn’t move that sub-step') })
  }

  async function pick() {
    flush()
    const picked = await pickMedia()
    if (!picked) return
    addMedia.mutate(
      { substepId: step.id, ...picked },
      {
        onError: (error) =>
          Toast.show({
            type: 'error',
            text1: 'Upload failed',
            text2: error instanceof Error ? error.message : 'That file could not be added.',
          }),
      },
    )
  }

  async function confirmRemove() {
    const ok = await confirmDialog({
      title: 'Delete sub-step',
      message: `Delete “${step.title}”${step.media.length ? ' and its media' : ''}?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (ok) {
      gone.current = true
      remove.mutate(step, { onError: () => oops('Couldn’t delete that sub-step') })
    }
  }

  async function confirmRemoveMedia(item: Attachment) {
    const ok = await confirmDialog({
      title: 'Remove media',
      message: 'Remove this from the sub-step?',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (ok) removeMedia.mutate(item, { onError: () => oops('Couldn’t remove that') })
  }

  if (editing) {
    return (
      <View
        layout={{
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.md,
          paddingLeft: 38,
        }}
      >
        <View
          layout={{ borderWidth: 1, paddingHorizontal: spacing.md }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.sm }}
        >
          <Input
            value={title}
            onChangeText={(next) => {
              setTitle(next)
              scheduleSave()
            }}
            placeholder="Sub-step"
            maxLength={500}
            layout={{ height: 40 }}
          />
        </View>
        <View
          layout={{ borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.sm }}
        >
          <Input
            value={instruction}
            onChangeText={(next) => {
              setInstruction(next)
              scheduleSave()
            }}
            multiline
            placeholder="How to do it (optional)"
            maxLength={4000}
            layout={{ height: 72 }}
          />
        </View>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {media.map((item) => (
            <View
              key={item.id}
              layout={{ width: THUMB, height: THUMB, overflow: 'hidden', borderWidth: 1 }}
              style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.sm }}
            >
              {item.media_type === 'image' && item.url ? (
                <RemoteImage uri={item.url} layout={{ width: '100%', height: '100%' }} />
              ) : (
                <View layout={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="videocam" size={20} color={colors.inkSoft} />
                </View>
              )}
              <Pressable
                onPress={() => void confirmRemoveMedia(item)}
                layout={{
                  position: 'absolute',
                  top: 3,
                  right: 3,
                  width: 20,
                  height: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                style={{ cornerRadius: 10, background: 'rgba(28, 24, 18, 0.6)' }}
              >
                <Icon name="close" size={14} color={colors.onMedia} />
              </Pressable>
            </View>
          ))}
          <Pressable
            onPress={() => void pick()}
            disabled={addMedia.isPending}
            layout={{
              width: THUMB,
              height: THUMB,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
            style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.sm }}
          >
            {addMedia.isPending ? (
              <Spinner color={colors.brand} />
            ) : (
              <>
                <Icon name="camera-outline" size={20} color={colors.brand} />
                <Text variant="meta" color={colors.brand}>
                  Add
                </Text>
              </>
            )}
          </Pressable>
        </View>
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <IconAction icon="arrow-up" disabled={index === 0} onPress={() => shift(-1)} />
          <IconAction icon="arrow-down" disabled={index === steps.length - 1} onPress={() => shift(1)} />
          <IconAction icon="trash-outline" danger onPress={() => void confirmRemove()} />
          <View layout={{ flex: 1 }} />
          <Pressable
            onPress={() => {
              flush()
              setEditing(false)
            }}
            layout={{ paddingHorizontal: spacing.md, paddingVertical: 6 }}
            style={{ background: colors.brand, cornerRadius: radii.pill }}
          >
            <Text variant="meta" color={colors.onBrand}>
              Done
            </Text>
          </Pressable>
        </View>
      </View>
    )
  }

  return (
    <View
      layout={{
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.md,
        paddingLeft: 38,
      }}
    >
      {step.instruction ? (
        <Text variant="body" color={colors.inkSoft}>
          {step.instruction}
        </Text>
      ) : null}
      {media.length > 0 ? (
        <View layout={{ overflow: 'hidden' }} style={{ cornerRadius: radii.button }}>
          <TaskMediaStrip items={media} maxHeight={360} />
        </View>
      ) : null}
      {writable ? (
        <Pressable
          onPress={startEditing}
          layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}
        >
          <Icon name="create-outline" size={14} color={colors.brandDeep} />
          <Text variant="meta" color={colors.brandDeep}>
            Edit sub-step
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function IconAction({
  icon,
  onPress,
  disabled,
  danger,
}: {
  icon: IconName
  onPress: () => void
  disabled?: boolean
  danger?: boolean
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      layout={{
        width: 32,
        height: 32,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      style={{
        cornerRadius: radii.sm,
        borderColor: colors.hairline,
        background: colors.surface,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name={icon} size={17} color={danger ? colors.priorityHigh : colors.inkSoft} />
    </Pressable>
  )
}

const THUMB = 64
