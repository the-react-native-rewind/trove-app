// Ported from src/app/task-new.tsx.
//
// Changed:
// - The Expo screen drew its own bottom sheet (FadeSheet with a grabber). This
//   route is presented as a native sheet, so it is built on the kit's `Sheet`:
//   a header with a back arrow, the step dots in the middle and a close
//   button, and Next at the bottom of the sheet. Next stays there when the
//   keyboard opens, so it is hidden while typing; return closes the keyboard.
// - The first step leads with how to write an action, and the field sits
//   under it, two lines tall, without opening the keyboard on its own.
// - Each step's question is its only heading. The pickers' own labels
//   ("Importance", "Circle", "Assignees") repeated it and are hidden here.
// - The capture field has a fixed height and the keyboard's default text
//   style: NitroUI inputs do not grow and take no font or colour.
//
// Dropped: the wide (tablet and desktop) layout, the dashed border on the
// "Add" tile, and accessibility labels.

import { useQueryClient } from '@tanstack/react-query'
import { View } from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'

import { pickMedia, uploadTaskMedia, type PickedMedia } from '@/data/attachments'
import { useAcceptInboxItem } from '@/data/inbox'
import { useSpaces } from '@/data/spaces'
import { useCreateTask, useTasks } from '@/data/tasks'
import { AssigneePicker, SpacePicker } from '@/features/form'
import { noteOutcomeGuideUse, OutcomeGuide } from '@/features/OutcomeGuide'
import { PrioritySlider } from '@/features/PrioritySlider'
import { useDictation } from '@/hooks/useDictation'
import { fallbackTitle, inferDueDate } from '@/lib/capture'
import { enrichCapture } from '@/lib/enrich'
import { formatDueDate } from '@/lib/format'
import { hapticLight, hapticMedium } from '@/lib/haptics'
import { DEFAULT_IMPORTANCE, peersForPlacement, ranksForPlacement } from '@/lib/importance'
import { rankForImportance } from '@/lib/rank'
import { supabase } from '@/lib/supabase'
import { localToday, parseDay } from '@/lib/today'
import { canWrite } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Input, type InputHandle } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { RemoteImage } from '@/ui/RemoteImage'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

type ViewProps = ComponentProps<typeof View>

/**
 * New action: a guided multi-step sheet. One thing per step so adding an
 * action feels like being walked through it, not filling in a wall of fields.
 *   1. What will be done (text + mic; title, description and due date
 *      inferred), with a short guide to writing it as an outcome
 *   2. Importance (where it sits among the circle's actions)
 *   3. Circle
 *   4. Who it's for
 *   5. Media (optional)
 * Status is always "To do". It starts assigned to you, so it shows on My Actions.
 * Opened prefilled (text + inboxId) when accepting an inbox line, and with
 * addToDay from the planner so the new action also lands on that day.
 */
const STEP_COUNT = 5
const STEP_WHAT = 0
const STEP_IMPORTANCE = 1
const STEP_CIRCLE = 2
const STEP_WHO = 3
const STEP_MEDIA = 4

const TILE = 88

const step: NonNullable<ViewProps['layout']> = { gap: spacing.sm }
const mediaTile: NonNullable<ViewProps['layout']> = {
  width: TILE,
  height: TILE,
  overflow: 'hidden',
  borderWidth: 1,
}
const mediaTileStyle = (colors: Palette): NonNullable<ViewProps['style']> => ({
  background: colors.surfaceAlt,
  borderColor: colors.hairline,
  cornerRadius: radii.card,
})

export function TaskNew() {
  const colors = useColors()
  const nav = useNav()
  const params = useParams<'TaskNew'>()
  const { data: spaces = [] } = useSpaces()
  const { userId } = useAuth()
  const { selectedSpaceId } = useSelectedSpace()
  const createTask = useCreateTask()
  const acceptInbox = useAcceptInboxItem()
  const queryClient = useQueryClient()

  const writableSpaces = spaces.filter((s) => canWrite(s.role))
  const preferredSpace = params.spaceId ?? selectedSpaceId
  const initialSpace = writableSpaces.some((s) => s.id === preferredSpace)
    ? preferredSpace
    : writableSpaces[0]?.id ?? null

  const [stepIndex, setStepIndex] = useState(STEP_WHAT)
  // Accepting an inbox line opens this sheet prefilled with the captured text.
  const [text, setText] = useState(params.text ?? '')
  const [spaceId, setSpaceId] = useState<string | null>(initialSpace)
  const [assigneeIds, setAssigneeIds] = useState<string[]>(userId ? [userId] : [])
  const [media, setMedia] = useState<PickedMedia[]>([])
  const [importance, setImportance] = useState(DEFAULT_IMPORTANCE)
  const [dismissedMatch, setDismissedMatch] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const circleTasks = useTasks(spaceId ?? '')
  const placementProjectId = spaceId === params.spaceId ? (params.projectId ?? null) : null
  const peerRanks = useMemo(
    () => ranksForPlacement(circleTasks.data ?? [], placementProjectId),
    [circleTasks.data, placementProjectId],
  )
  const peers = useMemo(
    () => peersForPlacement(circleTasks.data ?? [], placementProjectId),
    [circleTasks.data, placementProjectId],
  )
  const whatInput = useRef<InputHandle | null>(null)

  const isLast = stepIndex === STEP_MEDIA

  // Text present before the current dictation session started.
  const dictationBaseRef = useRef('')
  const dictation = useDictation((sessionTranscript) => {
    const base = dictationBaseRef.current
    const joiner = base && !base.endsWith(' ') ? ' ' : ''
    setText(base + joiner + sessionTranscript)
  })

  // The platform can dismiss a native sheet without going through `close`.
  const dictationRef = useRef(dictation)
  dictationRef.current = dictation
  useEffect(
    () => () => {
      if (dictationRef.current.listening) dictationRef.current.stop()
    },
    [],
  )

  function toggleDictation() {
    if (dictation.listening) {
      dictation.stop()
    } else {
      dictationBaseRef.current = text
      void dictation.start()
    }
  }

  const inferred = inferDueDate(text)
  const dueDate = inferred && inferred.matchedText !== dismissedMatch ? inferred.date : null

  function close() {
    if (dictation.listening) dictation.stop()
    nav.back()
  }

  async function addMedia() {
    const picked = await pickMedia()
    if (picked) setMedia((prev) => [...prev, picked])
  }

  /** Step 0 needs a line before the rest make sense; the circle has a default. */
  function goTo(target: number) {
    if (target > STEP_WHAT && !text.trim()) {
      setStepIndex(STEP_WHAT)
      setError('Write what will be done first.')
      return
    }
    setError(null)
    if (dictation.listening) dictation.stop()
    setStepIndex(Math.max(0, Math.min(STEP_COUNT - 1, target)))
  }

  async function onCreate() {
    setError(null)
    const rawText = text.trim()
    if (!rawText) {
      setStepIndex(STEP_WHAT)
      setError('Write what will be done, in your own words.')
      return
    }
    if (!spaceId) {
      setStepIndex(STEP_CIRCLE)
      setError('Choose a circle for this action.')
      return
    }
    hapticMedium()
    if (dictation.listening) dictation.stop()
    setSaving(true)
    try {
      const enriched = await enrichCapture({ rawText, inferredDueDate: dueDate })
      const title = enriched?.title?.trim() || fallbackTitle(rawText)
      const description = enriched ? enriched.description : rawText
      // A dismissed chip means "no date", whatever the model thinks.
      const due = dismissedMatch && !dueDate ? null : (enriched?.due_date ?? dueDate)

      const projectId = spaceId === params.spaceId ? (params.projectId ?? null) : null
      const task = await createTask.mutateAsync({
        space_id: spaceId,
        title,
        description,
        status: 'todo',
        priority: null,
        due_date: due,
        assignee_ids: assigneeIds,
        project_id: projectId,
        // Loaded peers put the action in the gap the slider is pointing at.
        // Until then the database still appends it, which matches the default.
        rank: circleTasks.isSuccess ? rankForImportance(peerRanks, importance) : undefined,
      })
      void noteOutcomeGuideUse()
      for (const m of media) {
        try {
          await uploadTaskMedia({
            taskId: task.id,
            spaceId,
            uri: m.uri,
            mediaType: m.mediaType,
            width: m.width,
            height: m.height,
            userId,
          })
        } catch {
          // A failed attachment shouldn't lose the created action.
        }
      }
      // Accepted from the inbox: link the line to its action and take it off
      // the inbox. A failure here shouldn't lose the created action.
      if (params.inboxId) {
        try {
          await acceptInbox.mutateAsync({ id: params.inboxId, taskId: task.id })
        } catch {
          // The action exists; the inbox line will be reconciled on next load.
        }
      }
      // Made from the planner: put it on the day that was showing. The action
      // is already saved, so a refusal here is reported, not thrown.
      const addToDay = params.addToDay ? parseDay(params.addToDay) : null
      if (addToDay) {
        const { error: dayError } = await supabase.rpc('add_today_item', {
          p_day: addToDay,
          p_text: null,
          p_task_id: task.id,
          p_as_of: localToday(),
        })
        if (dayError) {
          Toast.show({
            type: 'error',
            text1: 'Action added',
            text2: 'It could not be put on that day. Add it from the planner.',
          })
        } else {
          for (const key of ['today', 'yesterday', 'tomorrow', 'today-task-links', 'today-suggestions']) {
            void queryClient.invalidateQueries({ queryKey: [key] })
          }
        }
      }
      close()
    } catch {
      setError('We could not add that action. Try again.')
      setSaving(false)
    }
  }

  const noCircles = writableSpaces.length === 0

  if (noCircles) {
    return (
      <Sheet title="New action" onClose={close}>
        <Text variant="body" color={colors.inkSoft} layout={{ paddingVertical: spacing.lg }}>
          You need a circle you can add to first. Create one from the circles menu.
        </Text>
      </Sheet>
    )
  }

  return (
    <Sheet
      onClose={close}
      headerLeft={
        stepIndex > STEP_WHAT ? (
          <Pressable
            onPress={() => goTo(stepIndex - 1)}
            layout={{ width: 36, height: 36, alignItems: 'flex-start', justifyContent: 'center' }}
          >
            {/* The chevron's stroke sits further inside its glyph than the close cross does. */}
            <Icon name="chevron-back" size={26} color={colors.inkSoft} layout={{ marginLeft: 3 }} />
          </Pressable>
        ) : null
      }
      headerCenter={<Stepper index={stepIndex} onJump={goTo} />}
      scrollToEndOnKeyboard
      footer={
        <Button
          label={isLast ? (saving ? 'Polishing…' : 'Add action') : 'Next'}
          size="md"
          onPress={() => (isLast ? void onCreate() : goTo(stepIndex + 1))}
          loading={isLast && saving}
          haptic={isLast ? 'none' : 'light'}
        />
      }
    >
      <View layout={{ gap: spacing.md }}>
        {stepIndex === STEP_WHAT ? (
          <View layout={step}>
            <OutcomeGuide />
            <View
              layout={{
                alignSelf: 'stretch',
                overflow: 'hidden',
                borderWidth: 1,
                padding: spacing.md,
                gap: spacing.sm,
              }}
              style={{ background: colors.paper, borderColor: colors.hairline, cornerRadius: radii.card }}
            >
              <Input
                ref={whatInput}
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => goTo(STEP_WHAT + 1)}
                placeholder="What will be done?"
                multiline
                returnKeyType="done"
                layout={{ alignSelf: 'stretch', height: 52 }}
              />
              <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                {dictation.listening ? (
                  <Text variant="meta" color={colors.priorityHigh} layout={{ flex: 1, minWidth: 0 }}>
                    Listening…
                  </Text>
                ) : (
                  <Text variant="meta" color={colors.inkFaint} layout={{ flex: 1, minWidth: 0 }}>
                    A title and due date are worked out for you.
                  </Text>
                )}
                {dictation.available ? (
                  <Pressable
                    onPress={() => {
                      hapticLight()
                      toggleDictation()
                    }}
                    layout={{
                      flexGrow: 0,
                      flexShrink: 0,
                      width: 40,
                      height: 40,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    style={{
                      background: dictation.listening ? colors.priorityHigh : colors.brandSoft,
                      cornerRadius: 20,
                    }}
                  >
                    <Icon
                      name={dictation.listening ? 'stop' : 'mic-outline'}
                      size={20}
                      color={dictation.listening ? colors.onBrand : colors.brandDeep}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {dueDate ? (
              <View layout={{ flexDirection: 'row' }}>
                <View
                  layout={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs + 2,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs + 2,
                  }}
                  style={{ background: colors.brandSoft, cornerRadius: radii.pill }}
                >
                  <Icon name="calendar-outline" size={15} color={colors.brandDeep} />
                  <Text variant="meta" color={colors.brandDeep}>
                    Due {formatDueDate(dueDate)}
                  </Text>
                  {/* Padding with a matching negative margin stands in for hitSlop. */}
                  <Pressable
                    onPress={() => setDismissedMatch(inferred?.matchedText ?? null)}
                    layout={{ padding: spacing.sm, margin: -spacing.sm }}
                  >
                    <Icon name="close" size={15} color={colors.brandDeep} />
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {stepIndex === STEP_IMPORTANCE ? (
          <View layout={step}>
            <Text variant="label" color={colors.inkSoft}>
              How important is this?
            </Text>
            <Text variant="meta" color={colors.inkFaint}>
              Sets where it sits among the circle’s actions. You can nudge it later.
            </Text>
            <PrioritySlider value={importance} onChange={setImportance} peers={peers} showLabel={false} title={text} />
          </View>
        ) : null}

        {stepIndex === STEP_CIRCLE ? (
          <View layout={step}>
            <Text variant="label" color={colors.inkSoft}>
              Which circle?
            </Text>
            <SpacePicker
              showLabel={false}
              spaces={spaces}
              value={spaceId}
              onChange={(next) => {
                setSpaceId(next)
                setAssigneeIds(userId ? [userId] : [])
              }}
            />
          </View>
        ) : null}

        {stepIndex === STEP_WHO ? (
          <View layout={step}>
            <Text variant="label" color={colors.inkSoft}>
              Who’s it for?
            </Text>
            <AssigneePicker spaceId={spaceId} value={assigneeIds} onChange={setAssigneeIds} showLabel={false} />
          </View>
        ) : null}

        {stepIndex === STEP_MEDIA ? (
          <View layout={step}>
            <Text variant="label" color={colors.inkSoft}>
              Add media
            </Text>
            <Text variant="meta" color={colors.inkFaint}>
              Optional — a photo or video for context.
            </Text>
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {media.map((m, i) => (
                <Pressable
                  key={`${m.uri}-${i}`}
                  onLongPress={() => setMedia((prev) => prev.filter((_, idx) => idx !== i))}
                  layout={mediaTile}
                  style={mediaTileStyle(colors)}
                >
                  {m.mediaType === 'image' ? (
                    <RemoteImage uri={m.uri} layout={{ width: '100%', height: '100%' }} />
                  ) : (
                    <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="videocam" size={22} color={colors.brand} />
                    </View>
                  )}
                </Pressable>
              ))}
              <Pressable
                onPress={() => void addMedia()}
                layout={{ ...mediaTile, alignItems: 'center', justifyContent: 'center', gap: 2 }}
                style={mediaTileStyle(colors)}
              >
                <Icon name="add" size={24} color={colors.brand} />
                <Text variant="meta" color={colors.brand}>
                  Add
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {error ? (
          <Text variant="meta" color={colors.priorityHigh}>
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  )
}

/** A quiet progress rail: a dot per step, the current one stretched. */
function Stepper({ index, onJump }: { index: number; onJump: (i: number) => void }) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: STEP_COUNT }).map((_, i) => (
        // The padding is the touch target the original got from hitSlop; it
        // also supplies the gap between dots.
        <Pressable key={i} onPress={() => onJump(i)} layout={{ paddingVertical: 10, paddingHorizontal: 3 }}>
          <View
            layout={{ width: i === index ? 22 : 8, height: 8 }}
            style={{
              background: i === index ? colors.brand : i < index ? colors.brandDeep : colors.hairline,
              cornerRadius: 4,
            }}
          />
        </Pressable>
      ))}
    </View>
  )
}
