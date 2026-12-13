import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTaskMediaForTasks } from '@/data/attachments';
import { useRoster } from '@/data/members';
import { useProject } from '@/data/projects';
import { useSpaces } from '@/data/spaces';
import { useTasks } from '@/data/tasks';
import { sortTasksByUrgency } from '@/lib/board';
import { canWrite } from '@/lib/types';
import { colors, fonts, radii, spacing } from '@/theme/tokens';
import { AccentDot } from '../ui/Indicators';
import { Text } from '../ui/Text';
import { DeskCard } from './DeskCard';
import { PanelTop } from './PanelTop';

/**
 * A project in the desktop side panel: title, description and its actions
 * as cards. Clicking a card opens that action in the same panel.
 */
export function ProjectSidePanel({
  projectId,
  spaceId,
  onOpenTask,
  onClose,
}: {
  projectId: string;
  spaceId: string;
  onOpenTask: (id: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const { data: project, isLoading: projectLoading } = useProject(projectId);
  const { data: tasks = [], isLoading } = useTasks(spaceId);
  const { data: spaces = [] } = useSpaces();
  const { data: roster = [] } = useRoster(spaceId);
  const writable = canWrite(spaces.find((space) => space.id === spaceId)?.role);
  const agentIds = useMemo(
    () => new Set(roster.filter((member) => member.is_agent).map((member) => member.user_id)),
    [roster],
  );
  // Same order as the full project page: open by urgency, then done, newest first.
  const { open, done } = useMemo(() => {
    const inProject = tasks.filter((task) => task.project_id === projectId);
    return {
      open: sortTasksByUrgency(inProject.filter((task) => task.status !== 'done')),
      done: inProject
        .filter((task) => task.status === 'done')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    };
  }, [tasks, projectId]);
  const { data: media } = useTaskMediaForTasks([...open, ...done].map((task) => task.id));

  function addAction() {
    const params = new URLSearchParams({ spaceId, projectId });
    onClose();
    router.push(`/task-new?${params.toString()}` as never);
  }

  function card(task: (typeof open)[number]) {
    return (
      <DeskCard
        key={task.id}
        task={task}
        agentIds={agentIds}
        canWrite={writable}
        showProject={false}
        media={media?.[task.id]}
        onPress={() => onOpenTask(task.id)}
      />
    );
  }

  return (
    <View style={styles.panel}>
      <PanelTop
        label="Project"
        onClose={onClose}
        onOpenFull={() => {
          onClose();
          router.push(`/space/${spaceId}/project/${projectId}` as never);
        }}
      />
      {projectLoading || isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : !project ? (
        <View style={styles.center}>
          <Text variant="body" color={colors.inkSoft}>
            Could not load this project. It may have been archived.
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
          <View style={styles.titleRow}>
            <AccentDot color={project.color} size={12} />
            <Text style={styles.title}>{project.name}</Text>
          </View>
          {project.description ? (
            <Text variant="body" color={colors.inkSoft}>
              {project.description}
            </Text>
          ) : null}

          <View style={styles.sectionHead}>
            <Text style={styles.label}>Actions · {open.length} open</Text>
            {writable ? (
              <Pressable
                onPress={addAction}
                accessibilityRole="button"
                accessibilityLabel="Add action to project"
                style={styles.add}
              >
                <Ionicons name="add" size={16} color={colors.brandDeep} />
                <Text variant="meta" color={colors.brandDeep}>
                  Add action
                </Text>
              </Pressable>
            ) : null}
          </View>
          {open.length === 0 ? (
            <Text variant="meta" color={colors.inkFaint}>
              Nothing open in this project.
            </Text>
          ) : (
            <View style={styles.list}>{open.map(card)}</View>
          )}

          {done.length ? (
            <>
              <Text style={styles.label}>Done · {done.length}</Text>
              <View style={[styles.list, styles.done]}>{done.map(card)}</View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { flex: 1, backgroundColor: colors.surface },
  center: { padding: spacing.xxl, alignItems: 'center' },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: {
    flex: 1,
    fontFamily: fonts.displaySemiBold,
    fontSize: 23,
    lineHeight: 29,
    color: colors.ink,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.brandSoft,
  },
  list: { gap: spacing.sm },
  done: { opacity: 0.6 },
});
