// Ported from ../src/app/space/[id]/project/[projectId].tsx.
//
// Changed for NitroUI:
// - The actions are a native List (recycled cells) under the kit's Header,
//   rather than rows in a scroll view. The description and the loading, error
//   and empty states are rows of the same list.
// - Rows have no swipe. The status moves are on the row's hold sheet (see
//   TaskRow).

import {
  ListDataSource,
  List,
  useSafeAreaInsets,
  View,
  type ListItem,
  type ListRenderers,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useTaskMediaForTasks, type Attachment } from '@/data/attachments'
import { useArchiveProject, useProject } from '@/data/projects'
import { useSpaces } from '@/data/spaces'
import { useMoveTaskStatus, useTasks } from '@/data/tasks'
import { ProjectFormSheet } from '@/features/ProjectFormSheet'
import { TaskRow } from '@/features/TaskRow'
import { sortTasksByUrgency } from '@/lib/board'
import { confirmDialog } from '@/lib/dialog'
import { hapticLight } from '@/lib/haptics'
import { canWrite, type TaskStatus, type TaskWithRefs } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Header } from '@/ui/Header'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Screen } from '@/ui/Screen'
import { floatingShadow } from '@/ui/shadows'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

type Rows = {
  intro: { color: string; description: string }
  task: { task: TaskWithRefs; canWrite: boolean; media: Attachment[] | undefined }
  notice: 'loading' | 'error' | 'empty'
}

const FAB_SIZE = 58

export function Project() {
  const colors = useColors()
  const { id: spaceId, projectId } = useParams<'Project'>()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  // No `= []` defaults: a new array on every render would rebuild the list each time.
  const { data: spaces } = useSpaces()
  const { data: project, isLoading: projectLoading } = useProject(projectId ?? '')
  const { data: tasks, isLoading, isError } = useTasks(spaceId ?? '')
  const moveStatus = useMoveTaskStatus()
  const archive = useArchiveProject(spaceId ?? '')
  const role = spaces?.find((space) => space.id === spaceId)?.role
  const writable = canWrite(role)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  // One list: open actions by urgency, then done ones at the bottom (most
  // recently finished first), faded out in the row below.
  const actions = useMemo(() => {
    const inProject = (tasks ?? []).filter((task) => task.project_id === projectId)
    const open = sortTasksByUrgency(inProject.filter((task) => task.status !== 'done'))
    const done = inProject
      .filter((task) => task.status === 'done')
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    return [...open, ...done]
  }, [tasks, projectId])
  const media = useTaskMediaForTasks(actions.map((task) => task.id))
  const mediaByTask = media.data

  function addAction() {
    hapticLight()
    nav.push('TaskNew', { spaceId: spaceId ?? '', projectId: projectId ?? '' })
  }

  async function deleteProject() {
    if (!project) return
    setMenuOpen(false)
    const confirmed = await confirmDialog({
      title: 'Delete this project?',
      message:
        'Its actions stay in the circle and remain on the Actions list.',
      confirmLabel: 'Delete project',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await archive.mutateAsync(project.id)
      nav.back()
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Could not delete that project',
        text2: 'Please try again.',
      })
    }
  }

  // The renderers below are created once, so they reach these through a ref.
  const open = (id: string) => nav.push('Task', { id })
  const move = (id: string, status: TaskStatus) => moveStatus.mutate({ id, status })
  const handlers = useRef({ open, move })
  handlers.current = { open, move }

  const renderers = useMemo<ListRenderers<Rows>>(
    () => ({
      intro: ({ item }) => (
        <View
          layout={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xl,
          }}
        >
          <AccentDot color={item.data.color} size={10} />
          <Text variant="body" color={colors.inkSoft} layout={{ flex: 1 }}>
            {item.data.description}
          </Text>
        </View>
      ),
      task: ({ item }) => (
        <View
          layout={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
          style={{ opacity: item.data.task.status === 'done' ? 0.55 : 1 }}
        >
          <TaskRow
            task={item.data.task}
            canWrite={item.data.canWrite}
            canSelect={false}
            onOpen={() => handlers.current.open(item.data.task.id)}
            onMove={(next) => handlers.current.move(item.data.task.id, next)}
            media={item.data.media}
          />
        </View>
      ),
      notice: ({ item }) =>
        item.data === 'loading' ? (
          <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
            <Spinner color={colors.brand} />
          </View>
        ) : item.data === 'error' ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Could not load this project"
            body="It may have been archived, or you may not be able to see it."
          />
        ) : (
          <EmptyState
            icon="leaf-outline"
            title="No actions yet"
            body="Actions in this project show up here, in one list. Tap the plus to add one."
          />
        ),
    }),
    [],
  )

  const source = useMemo(
    () =>
      new ListDataSource<Rows>({
        isContentEqualByType: {
          intro: (before, after) =>
            before.data.color === after.data.color && before.data.description === after.data.description,
          task: (before, after) =>
            before.data.task === after.data.task &&
            before.data.canWrite === after.data.canWrite &&
            before.data.media === after.data.media,
          notice: (before, after) => before.data === after.data,
        },
      }),
    [],
  )
  useEffect(() => () => source.release(), [source])

  const loading = isLoading || projectLoading
  const failed = isError || !project
  const projectColor = project?.color
  const description = project?.description
  useEffect(() => {
    const items: ListItem<Rows>[] = []
    if (projectColor !== undefined && description) {
      items.push({ type: 'intro', key: 'intro', data: { color: projectColor, description } })
    }
    if (loading || failed || actions.length === 0) {
      const notice = loading ? 'loading' : failed ? 'error' : 'empty'
      items.push({ type: 'notice', key: notice, data: notice })
    } else {
      for (const task of actions) {
        items.push({
          type: 'task',
          key: task.id,
          data: { task, canWrite: writable, media: mediaByTask?.[task.id] },
        })
      }
    }
    source.replaceData(items)
  }, [source, actions, writable, mediaByTask, loading, failed, projectColor, description])

  return (
    <Screen edges={[]}>
      <Header
        title={project?.name ?? 'Project'}
        right={
          writable && project ? (
            <Pressable
              onPress={() => {
                hapticLight()
                setMenuOpen(true)
              }}
              layout={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="ellipsis-horizontal" size={22} color={colors.ink} />
            </Pressable>
          ) : null
        }
      />
      <List
        dataSource={source}
        renderers={renderers}
        estimatedItemSize={96}
        contentPadding={{ top: spacing.lg, bottom: spacing.xxl + insets.bottom }}
        showsVerticalScrollIndicator={false}
        layout={{ flex: 1 }}
      />
      {writable && project ? (
        <Pressable
          onPress={addAction}
          layout={{
            position: 'absolute',
            right: spacing.lg,
            bottom: insets.bottom + spacing.lg,
            width: FAB_SIZE,
            height: FAB_SIZE,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          style={{ background: colors.brand, cornerRadius: FAB_SIZE / 2, boxShadow: floatingShadow }}
        >
          <Icon name="add" size={30} color={colors.onBrand} />
        </Pressable>
      ) : null}
      <FadeSheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <SheetBottom
          layout={{ padding: spacing.lg, gap: spacing.md }}
          style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
        >
          <Text variant="sectionHeading">{project?.name ?? 'Project'}</Text>
          <Button
            label="Edit project"
            variant="secondary"
            size="md"
            onPress={() => {
              setMenuOpen(false)
              setEditOpen(true)
            }}
          />
          <Button
            label="Delete project"
            variant="danger"
            size="md"
            onPress={() => void deleteProject()}
          />
        </SheetBottom>
      </FadeSheet>
      <ProjectFormSheet
        visible={editOpen}
        spaceId={spaceId ?? ''}
        project={project}
        onClose={() => setEditOpen(false)}
      />
    </Screen>
  )
}
