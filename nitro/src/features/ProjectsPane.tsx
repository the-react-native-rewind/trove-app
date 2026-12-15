// Ported from src/components/ProjectsPane.tsx.
//
// The list is NitroUI's native List (the only way to get pull-to-refresh).
// Changed: `contentContainerStyle` became `contentPadding` (the list's own
// padding prop). Dropped: the accessibility props.
// The empty state is a row of the list rather than a centred overlay, so
// "pull to refresh" still works on it.

import {
  ListDataSource,
  List,
  View,
  type EdgeInsets,
  type ListItem,
  type ListRenderers,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef } from 'react'

import type { Project, TaskAssignee } from '@/lib/types'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { AvatarStack } from '@/ui/Avatar'
import { EmptyState } from '@/ui/EmptyState'
import { Icon, type IconName } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'

export const PROJECTS_EMPTY = {
  title: 'No projects yet',
  body: 'Projects help you organise collections of actions in Trove, and invite people who may only belong to certain efforts in a circle.',
}

export type ProjectStat = { done: number; total: number; assignees: TaskAssignee[] }

type Rows = {
  project: { project: Project; stat: ProjectStat | undefined }
  empty: { icon: IconName; title: string; body: string }
}

function sameStat(a: ProjectStat | undefined, b: ProjectStat | undefined): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  return (
    a.done === b.done &&
    a.total === b.total &&
    a.assignees.length === b.assignees.length &&
    a.assignees.every((person, index) => {
      const other = b.assignees[index]
      return (
        other !== undefined &&
        person.id === other.id &&
        person.display_name === other.display_name &&
        person.avatar_url === other.avatar_url
      )
    })
  )
}

function ProjectCard({
  project,
  stat,
  onOpen,
}: {
  project: Project
  stat: ProjectStat | undefined
  onOpen: (project: Project) => void
}) {
  const colors = useColors()
  const total = stat?.total ?? 0
  const done = stat?.done ?? 0
  const fraction = total > 0 ? done / total : 0
  return (
    // The gap between cards is padding on the cell: a margin would sit
    // outside the view the list measures.
    <View layout={{ paddingBottom: spacing.sm }}>
      <Pressable
        onPress={() => onOpen(project)}
        layout={{ gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderWidth: 1 }}
        style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
      >
        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AccentDot color={project.color} size={12} />
          <Text variant="bodyMedium" numberOfLines={1} layout={{ flex: 1 }}>
            {project.name}
          </Text>
          {stat && stat.assignees.length > 0 ? (
            <AvatarStack people={stat.assignees} size={24} ringColor={colors.surface} />
          ) : null}
          <Icon name="chevron-forward" size={18} color={colors.inkFaint} />
        </View>

        {project.description ? (
          <Text variant="meta" color={colors.inkFaint} numberOfLines={2}>
            {project.description}
          </Text>
        ) : null}

        {total > 0 ? (
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View layout={{ flex: 1, height: 6, overflow: 'hidden' }} style={{ background: colors.hairline, cornerRadius: 3 }}>
              <View
                layout={{ height: 6, width: `${Math.round(fraction * 100)}%` }}
                style={{ background: colors.brand, cornerRadius: 3 }}
              />
            </View>
            <Text variant="meta" color={colors.inkSoft}>
              {done} of {total} done
            </Text>
          </View>
        ) : (
          <Text variant="meta" color={colors.inkFaint}>
            No actions yet
          </Text>
        )}
      </Pressable>
    </View>
  )
}

export function ProjectsPane({
  projects,
  stats,
  isLoading,
  isError,
  refreshing,
  onRefresh,
  onOpen,
  contentPadding,
  onScroll,
  refreshOffset,
}: {
  projects: Project[]
  stats?: Record<string, ProjectStat>
  isLoading: boolean
  isError: boolean
  refreshing: boolean
  onRefresh: () => void
  onOpen: (project: Project) => void
  /** Space inside the scrolling content, in points. */
  contentPadding?: Partial<EdgeInsets>
  onScroll?: (event: { contentOffset: { y: number } }) => void
  /** Moves the refresh spinner down, below a header drawn over the list. */
  refreshOffset?: number
}) {
  const colors = useColors()
  // Rows are rendered by the list, outside this render, so they reach the
  // latest handler through a ref.
  const onOpenRef = useRef(onOpen)
  onOpenRef.current = onOpen

  const renderers = useMemo<ListRenderers<Rows>>(
    () => ({
      project: ({ item }) => (
        <ProjectCard
          project={item.data.project}
          stat={item.data.stat}
          onOpen={(project) => onOpenRef.current(project)}
        />
      ),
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
          project: (a, b) => a.data.project === b.data.project && sameStat(a.data.stat, b.data.stat),
          empty: (a, b) => a.data.icon === b.data.icon && a.data.title === b.data.title && a.data.body === b.data.body,
        },
      }),
    [],
  )
  useEffect(() => () => source.release(), [source])

  useEffect(() => {
    const items: ListItem<Rows>[] = projects.map((project) => ({
      type: 'project',
      key: project.id,
      data: { project, stat: stats?.[project.id] },
    }))
    if (items.length === 0 && !isLoading) {
      items.push({
        type: 'empty',
        key: 'empty',
        data: isError
          ? { icon: 'cloud-offline-outline', title: 'Could not load projects', body: 'Pull to refresh and try again.' }
          : { icon: 'layers-outline', ...PROJECTS_EMPTY },
      })
    }
    source.replaceData(items)
  }, [source, projects, stats, isLoading, isError])

  return (
    <List
      dataSource={source}
      renderers={renderers}
      estimatedItemSize={96}
      contentPadding={contentPadding}
      refreshControl={{ refreshing, onRefresh, tintColor: colors.brand, progressViewOffset: refreshOffset }}
      onScroll={onScroll}
      showsVerticalScrollIndicator={false}
      layout={{ flex: 1 }}
    />
  )
}
