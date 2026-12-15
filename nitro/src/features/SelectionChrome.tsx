// Ported from src/components/SelectionChrome.tsx.
//
// Dropped: the accessibility props, and `hitSlop` (the header buttons get
// padding instead).
//
// The original also left selection mode on Android's Back button. In NitroUI
// that is the screen's `onAndroidBackPress` navigation option, which has to be
// set where the screen is registered, so Back is not handled here.

import { useQueries } from '@tanstack/react-query'
import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { fetchRoster } from '@/data/members'
import { useBulkUpdateTasks } from '@/data/tasks'
import { peopleInEveryCircle, sharedAssigneeIds, uniqueSpaceIds, type AssignablePerson } from '@/lib/assign'
import { qk } from '@/lib/queryClient'
import type { RosterMember, TaskWithRefs } from '@/lib/types'
import { useSelection } from '@/providers/SelectionProvider'
import { radii, spacing, type Palette } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { Divider } from '@/ui/Divider'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { floatingShadow } from '@/ui/shadows'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

const DISABLED_OPACITY = 0.45

export function SelectionHeader({ listIds, wide }: { listIds: readonly string[]; wide?: boolean }) {
  const colors = useColors()
  const { count, exit, selectAll, isSelected } = useSelection()
  const allSelected = listIds.length > 0 && listIds.every((id) => isSelected(id))
  const label = count === 1 ? '1 selected' : `${count} selected`
  const selectAllDisabled = listIds.length === 0 || allSelected

  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        gap: spacing.sm,
        ...(wide ? { paddingHorizontal: spacing.xl, paddingTop: spacing.lg } : null),
      }}
    >
      <Pressable onPress={exit} layout={{ minWidth: 76, paddingVertical: spacing.sm }}>
        <Text variant="bodyMedium" color={colors.brandDeep}>
          Cancel
        </Text>
      </Pressable>
      <Text variant="sectionHeading" align="center" layout={{ flex: 1 }}>
        {label}
      </Text>
      <Pressable
        onPress={() => selectAll(listIds)}
        disabled={selectAllDisabled}
        layout={{ minWidth: 76, paddingVertical: spacing.sm }}
      >
        <Text variant="bodyMedium" color={selectAllDisabled ? colors.inkFaint : colors.brandDeep} align="end">
          Select all
        </Text>
      </Pressable>
    </View>
  )
}

const actionLayout = {
  flex: 1,
  minHeight: 48,
  alignItems: 'center',
  justifyContent: 'center',
  flexDirection: 'row',
  gap: spacing.sm,
} as const

export function SelectionActionBar({
  tasks,
  projects = [],
}: {
  tasks: readonly TaskWithRefs[]
  projects?: readonly { id: string; name: string; color: string }[]
}) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const { active, selectedIds, count, exit } = useSelection()
  const bulk = useBulkUpdateTasks()
  const [assignOpen, setAssignOpen] = useState(false)
  const [projectOpen, setProjectOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState<'complete' | null>(null)

  if (!active) return null

  const selected = tasks.filter((task) => selectedIds.has(task.id))
  const ids = selected.map((task) => task.id)
  const canComplete = selected.some((task) => task.status !== 'done')
  const showProject = projects.length > 0
  const noneOrBusy = count === 0 || bulk.isPending
  const completeDisabled = !canComplete || bulk.isPending

  async function complete() {
    if (!canComplete || bulk.isPending) return
    setPendingAction('complete')
    try {
      await bulk.mutateAsync({
        ids,
        status: 'done',
        celebrateCompletion: true,
      })
      exit()
    } catch (error) {
      showBulkError(error)
    } finally {
      setPendingAction(null)
    }
  }

  return (
    <>
      <View
        layout={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        style={{ background: colors.surface, boxShadow: floatingShadow }}
      >
        <Divider />
        <View
          layout={{
            flexDirection: 'row',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          }}
        >
          <Pressable
            onPress={() => setAssignOpen(true)}
            disabled={noneOrBusy}
            layout={{ ...actionLayout, borderWidth: 1 }}
            style={{
              background: colors.surfaceAlt,
              borderColor: colors.hairline,
              cornerRadius: radii.button,
              opacity: noneOrBusy ? DISABLED_OPACITY : 1,
            }}
          >
            <Icon name="person-outline" size={18} color={colors.ink} />
            <Text variant="bodyMedium">Assign</Text>
          </Pressable>
          {showProject ? (
            <Pressable
              onPress={() => setProjectOpen(true)}
              disabled={noneOrBusy}
              layout={{ ...actionLayout, borderWidth: 1 }}
              style={{
                background: colors.surfaceAlt,
                borderColor: colors.hairline,
                cornerRadius: radii.button,
                opacity: noneOrBusy ? DISABLED_OPACITY : 1,
              }}
            >
              <Icon name="layers-outline" size={18} color={colors.ink} />
              <Text variant="bodyMedium" numberOfLines={1}>
                Project
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void complete()}
            disabled={completeDisabled}
            layout={actionLayout}
            style={{
              background: colors.brand,
              cornerRadius: radii.button,
              opacity: completeDisabled ? DISABLED_OPACITY : 1,
            }}
          >
            {pendingAction === 'complete' || bulk.isPending ? (
              <Spinner color={colors.onBrand} />
            ) : (
              <Icon name="checkmark" size={22} color={colors.onBrand} />
            )}
          </Pressable>
        </View>
      </View>
      <AssignSheet
        visible={assignOpen}
        tasks={selected}
        pending={bulk.isPending}
        onClose={() => setAssignOpen(false)}
        onApply={async (people) => {
          try {
            await bulk.mutateAsync({
              ids,
              setAssignees: true,
              assigneeIds: people.map((person) => person.userId),
              assignees: people.map((person) => ({
                id: person.userId,
                display_name: person.displayName,
                avatar_url: person.avatarUrl,
              })),
            })
            setAssignOpen(false)
            exit()
          } catch (error) {
            showBulkError(error)
          }
        }}
      />
      <ProjectSheet
        visible={projectOpen}
        tasks={selected}
        projects={projects}
        pending={bulk.isPending}
        onClose={() => setProjectOpen(false)}
        onApply={async (projectId) => {
          try {
            await bulk.mutateAsync({
              ids,
              setProject: true,
              projectId,
            })
            setProjectOpen(false)
            exit()
          } catch (error) {
            showBulkError(error)
          }
        }}
      />
    </>
  )
}

function sharedProjectId(tasks: readonly TaskWithRefs[]): string | null | 'mixed' {
  if (tasks.length === 0) return null
  const first = tasks[0]?.project_id ?? null
  return tasks.every((task) => (task.project_id ?? null) === first) ? first : 'mixed'
}

const sheetLayout = { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md } as const
const sheetStyle = (colors: Palette) => ({
  background: colors.surface,
  cornerRadius: radii.lg,
  maskedCorners: ['topLeft', 'topRight'],
}) satisfies NonNullable<Parameters<typeof SheetBottom>[0]['style']>

// The list inside a sheet: as tall as its rows, up to a cap, then it scrolls.
const rosterLayout = { flex: 0, flexShrink: 1, maxHeight: 320 } as const
const rosterContentLayout = { gap: spacing.sm, paddingBottom: spacing.sm } as const

const rowLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm + 2,
} as const

const closeLayout = { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' } as const

function SheetHeader({ title, iconSize, onClose }: { title: string; iconSize: number; onClose: () => void }) {
  const colors = useColors()
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="sectionHeading">{title}</Text>
      <Pressable onPress={onClose} layout={closeLayout}>
        <Icon name="close" size={iconSize} color={colors.inkSoft} />
      </Pressable>
    </View>
  )
}

function ApplyButton({ pending, disabled, onPress }: { pending: boolean; disabled: boolean; onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      layout={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: colors.brand, cornerRadius: radii.button, opacity: disabled ? DISABLED_OPACITY : 1 }}
    >
      {pending ? (
        <Spinner color={colors.onBrand} />
      ) : (
        <Text variant="bodyMedium" color={colors.onBrand}>
          Apply
        </Text>
      )}
    </Pressable>
  )
}

function UnassignedIcon({ name }: { name: 'remove-outline' | 'person-outline' }) {
  const colors = useColors()
  return (
    <View
      layout={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: colors.surface, cornerRadius: 14 }}
    >
      <Icon name={name} size={16} color={colors.inkSoft} />
    </View>
  )
}

function ProjectSheet({
  visible,
  tasks,
  projects,
  pending,
  onClose,
  onApply,
}: {
  visible: boolean
  tasks: readonly TaskWithRefs[]
  projects: readonly { id: string; name: string; color: string }[]
  pending: boolean
  onClose: () => void
  onApply: (projectId: string | null) => void
}) {
  const colors = useColors()
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [wasOpen, setWasOpen] = useState(visible)
  if (visible && !wasOpen) {
    setWasOpen(true)
    setPicked(undefined)
  } else if (!visible && wasOpen) {
    setWasOpen(false)
  }
  const shared = sharedProjectId(tasks)
  const selectedId = picked === undefined ? (shared === 'mixed' ? undefined : shared) : picked

  return (
    <FadeSheet visible={visible} onClose={onClose}>
      <SheetBottom layout={sheetLayout} style={sheetStyle(colors)}>
        <SheetHeader title="Project" iconSize={22} onClose={onClose} />
        <Text variant="meta" color={colors.inkFaint}>
          One action sits in one project. Clear it to leave the action in the circle list.
        </Text>
        <Scroll layout={rosterLayout} contentLayout={rosterContentLayout}>
          <Pressable
            onPress={() => setPicked(null)}
            layout={rowLayout}
            style={{
              background: selectedId === null ? colors.brandSoft : colors.surfaceAlt,
              cornerRadius: radii.button,
            }}
          >
            <UnassignedIcon name="remove-outline" />
            <Text variant="bodyMedium" layout={{ flex: 1 }}>
              No project
            </Text>
            {selectedId === null ? <Icon name="checkmark" size={18} color={colors.brandDeep} /> : null}
          </Pressable>
          {projects.map((project) => {
            const on = selectedId === project.id
            return (
              <Pressable
                key={project.id}
                onPress={() => setPicked(project.id)}
                layout={rowLayout}
                style={{ background: on ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.button }}
              >
                <AccentDot color={project.color} size={12} />
                <Text variant="bodyMedium" layout={{ flex: 1 }}>
                  {project.name}
                </Text>
                {on ? <Icon name="checkmark" size={18} color={colors.brandDeep} /> : null}
              </Pressable>
            )
          })}
        </Scroll>
        <ApplyButton
          pending={pending}
          disabled={pending || selectedId === undefined}
          onPress={() => {
            if (selectedId === undefined) return
            onApply(selectedId)
          }}
        />
      </SheetBottom>
    </FadeSheet>
  )
}

function AssignSheet({
  visible,
  tasks,
  pending,
  onClose,
  onApply,
}: {
  visible: boolean
  tasks: readonly TaskWithRefs[]
  pending: boolean
  onClose: () => void
  onApply: (people: AssignablePerson[]) => void
}) {
  const colors = useColors()
  const spaceIds = uniqueSpaceIds(tasks)
  const rosters = useQueries({
    queries: spaceIds.map((spaceId) => ({
      queryKey: qk.roster(spaceId),
      queryFn: () => fetchRoster(spaceId),
      enabled: visible && spaceIds.length > 0,
    })),
  })
  const loading = rosters.some((query) => query.isLoading)
  const failed = rosters.some((query) => query.isError)
  const people = peopleInEveryCircle(rosters.map((query) => (query.data ? rosterPeople(query.data) : [])))
  const severalCircles = spaceIds.length > 1
  const loaded = rosters.length > 0 && rosters.every((query) => query.isSuccess)
  const [picked, setPicked] = useState<string[] | null>(null)
  const [wasOpen, setWasOpen] = useState(visible)
  if (visible && !wasOpen) {
    setWasOpen(true)
    setPicked(null)
  } else if (!visible && wasOpen) {
    setWasOpen(false)
  }

  const selectedIds = picked ?? sharedAssigneeIds(tasks)
  const everyEmpty = tasks.length > 0 && tasks.every((task) => task.assignees.length === 0)
  const unassignedSelected = selectedIds.length === 0 && (picked !== null || everyEmpty)

  function togglePerson(userId: string) {
    setPicked((current) => {
      const base = current ?? sharedAssigneeIds(tasks)
      return base.includes(userId) ? base.filter((id) => id !== userId) : [...base, userId]
    })
  }

  return (
    <FadeSheet visible={visible} onClose={onClose}>
      <SheetBottom layout={sheetLayout} style={sheetStyle(colors)}>
        <SheetHeader title="Assign" iconSize={24} onClose={onClose} />

        <Text variant="meta" color={colors.inkSoft}>
          This replaces the assignees on every selected task.
        </Text>

        {severalCircles ? (
          <Text variant="meta" color={colors.inkSoft}>
            {loaded && people.length === 0
              ? 'These tasks are in more than one circle, and nobody belongs to all of them. You can still unassign them.'
              : 'These tasks are in more than one circle. Only people in every one of them are listed.'}
          </Text>
        ) : null}

        {loading ? (
          <View layout={{ alignItems: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : null}
        {failed ? (
          <Text variant="meta" color={colors.priorityHigh}>
            Couldn’t load members. Try again.
          </Text>
        ) : null}

        <Scroll layout={rosterLayout} contentLayout={rosterContentLayout}>
          <AssignRow
            label="Unassigned"
            selected={unassignedSelected}
            disabled={pending}
            onPress={() => setPicked([])}
          />
          {people.map((person) => (
            <AssignRow
              key={person.userId}
              label={person.displayName ?? 'Member'}
              person={person}
              selected={selectedIds.includes(person.userId)}
              disabled={pending}
              onPress={() => togglePerson(person.userId)}
            />
          ))}
        </Scroll>

        <ApplyButton
          pending={pending}
          disabled={pending || loading || failed || !loaded}
          onPress={() =>
            onApply(
              selectedIds.flatMap((id) => {
                const person = people.find((candidate) => candidate.userId === id)
                return person ? [person] : []
              }),
            )
          }
        />
      </SheetBottom>
    </FadeSheet>
  )
}

function AssignRow({
  label,
  person,
  selected,
  disabled,
  onPress,
}: {
  label: string
  person?: AssignablePerson
  selected: boolean
  disabled: boolean
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      layout={rowLayout}
      style={{
        background: selected ? colors.brandSoft : colors.surfaceAlt,
        cornerRadius: radii.button,
        opacity: disabled ? DISABLED_OPACITY : 1,
      }}
    >
      {person ? (
        <Avatar name={person.displayName} uri={person.avatarUrl} size={28} />
      ) : (
        <UnassignedIcon name="person-outline" />
      )}
      <Text variant="bodyMedium" layout={{ flex: 1 }}>
        {label}
      </Text>
      {selected ? <Icon name="checkmark" size={18} color={colors.brandDeep} /> : null}
    </Pressable>
  )
}

function rosterPeople(roster: RosterMember[]): AssignablePerson[] {
  return roster.flatMap((member) =>
    member.profile
      ? [
          {
            userId: member.user_id,
            displayName: member.profile.display_name,
            avatarUrl: member.profile.avatar_url,
          },
        ]
      : [],
  )
}

function showBulkError(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  const detail = /not in every circle/i.test(message)
    ? 'Those people aren’t in every circle.'
    : /not in this circle/i.test(message)
      ? 'That project is not in this circle.'
      : 'Nothing was changed.'
  Toast.show({ type: 'error', text1: 'Couldn’t update those tasks', text2: detail })
}
