import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

import { FieldLabel } from '../form';
import { PanelFields } from './PanelFields';
import { PanelMedia } from './PanelMedia';
import { PanelTop } from './PanelTop';
import { ProjectSidePanel } from './ProjectSidePanel';
import { MarkdownNotes } from '../MarkdownNotes';
import { AgentLogSection, TaskHandoffBlock } from '../TaskHandoff';
import { SpaceTag } from '../ui/Indicators';
import { Text } from '../ui/Text';
import { useSpaces } from '@/data/spaces';
import { useTask, useTaskHandoffs, useUpdateTask, type TaskPatch } from '@/data/tasks';
import {
  addChecklistItem,
  daysSinceActivity,
  formatActivityAge,
  isStale,
  lastActivityAt,
  notesWithoutChecklist,
  parseChecklist,
  toggleChecklistItem,
} from '@/lib/desk';
import { canManage, canWrite } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

/** The panel takes 40% of the window, within readable bounds. */
export function sidePanelWidth(windowWidth: number): number {
  return Math.min(windowWidth, Math.max(420, Math.min(760, Math.round(windowWidth * 0.4))));
}

const AUTOSAVE_MS = 700;

/**
 * The side panel as a full-height sheet floating over the whole window.
 * The page behind is dimmed but never resized; click the scrim or press
 * Escape (web) to close.
 */
export function TaskPanelOverlay({
  taskId,
  project = null,
  onClose,
}: {
  taskId: string | null;
  /** A project opened from the Projects tab; its tasks open inside the same panel. */
  project?: { id: string; spaceId: string } | null;
  onClose: () => void;
}) {
  const open = taskId !== null || project !== null;
  const { width: windowWidth } = useWindowDimensions();
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close panel"
          style={styles.scrim}
        />
        {open ? (
          <View style={[styles.floating, { width: sidePanelWidth(windowWidth) }]}>
            {project ? (
              <ProjectPanelStack key={project.id} project={project} onClose={onClose} />
            ) : taskId ? (
              <TaskSidePanel key={taskId} taskId={taskId} onClose={onClose} />
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** A project, then one of its tasks on top with a back arrow to the project. */
function ProjectPanelStack({
  project,
  onClose,
}: {
  project: { id: string; spaceId: string };
  onClose: () => void;
}) {
  const [taskId, setTaskId] = useState<string | null>(null);
  if (taskId) {
    return (
      <TaskSidePanel
        key={taskId}
        taskId={taskId}
        onClose={onClose}
        onBack={() => setTaskId(null)}
      />
    );
  }
  return (
    <ProjectSidePanel
      projectId={project.id}
      spaceId={project.spaceId}
      onOpenTask={setTaskId}
      onClose={onClose}
    />
  );
}

/**
 * The task, open on the right of the board or list. Everything the full
 * task page has, edited in place, so a manager never loses their place.
 */
export function TaskSidePanel({
  taskId,
  onClose,
  onBack,
}: {
  taskId: string;
  onClose: () => void;
  onBack?: () => void;
}) {
  const router = useRouter();
  const { userId } = useAuth();
  const { data: task, isLoading } = useTask(taskId);
  const { data: spaces = [] } = useSpaces();
  const { data: handoffs = [] } = useTaskHandoffs(taskId);
  const updateTask = useUpdateTask();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [newStep, setNewStep] = useState('');
  const loadedId = useRef<string | null>(null);
  const saved = useRef({ title: '', notes: '' });
  const latest = useRef({ id: '', title: '', notes: '' });

  // Load the task once it arrives, then follow server changes while not typing.
  useEffect(() => {
    if (!task) return;
    if (loadedId.current !== task.id) {
      loadedId.current = task.id;
      saved.current = { title: task.title, notes: task.description ?? '' };
      setTitle(task.title);
      setNotes(task.description ?? '');
      return;
    }
    if (!editingNotes && (task.description ?? '') !== saved.current.notes) {
      saved.current.notes = task.description ?? '';
      setNotes(task.description ?? '');
    }
  }, [task, editingNotes]);

  useEffect(() => {
    latest.current = { id: task?.id ?? '', title, notes };
  }, [task?.id, title, notes]);

  function save(patch: Omit<TaskPatch, 'id'>) {
    const id = latest.current.id;
    if (!id) return;
    updateTask.mutate(
      { id, ...patch },
      {
        onError: () =>
          Toast.show({
            type: 'error',
            text1: 'Couldn’t save that change',
            text2: 'Please try again.',
          }),
      },
    );
  }

  function flush() {
    const { title: nextTitle, notes: nextNotes } = latest.current;
    if (nextTitle.trim() && nextTitle.trim() !== saved.current.title) {
      saved.current.title = nextTitle.trim();
      save({ title: nextTitle });
    }
    if (nextNotes !== saved.current.notes) {
      saved.current.notes = nextNotes;
      save({ description: nextNotes });
    }
  }

  // Autosave after a pause in typing, and on switching task or closing.
  useEffect(() => {
    const handle = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(handle);
  }, [title, notes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => flush(), [taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = useMemo(() => parseChecklist(notes), [notes]);

  const activity = useMemo(() => {
    if (!task) return [];
    const lines: {
      key: string;
      at: string;
      icon: keyof typeof Ionicons.glyphMap;
      text: string;
    }[] = [];
    for (const handoff of handoffs) {
      lines.push({
        key: `handoff-${handoff.id}`,
        at: handoff.created_at,
        icon: 'swap-horizontal',
        text: `${handoff.from_name ?? 'Former member'} handed it to ${handoff.to_name ?? 'someone'}`,
      });
    }
    lines.push({
      key: 'updated',
      at: task.updated_at,
      icon: 'create-outline',
      text: 'Last change',
    });
    lines.push({
      key: 'created',
      at: task.created_at,
      icon: 'add-circle-outline',
      text: 'Created',
    });
    return lines.sort((a, b) => b.at.localeCompare(a.at));
  }, [task, handoffs]);

  if (isLoading || !task) {
    return (
      <View style={styles.panel}>
        <PanelTop onClose={onClose} onBack={onBack} />
        <View style={styles.center}>
          {isLoading ? (
            <ActivityIndicator color={colors.brand} />
          ) : (
            <Text variant="body" color={colors.inkSoft}>
              This action is no longer here. It may have been deleted.
            </Text>
          )}
        </View>
      </View>
    );
  }

  const role = spaces.find((space) => space.id === task.space_id)?.role;
  const writable = canWrite(role);
  const stale = isStale(task);
  const quietDays = daysSinceActivity(task);
  const lastActivity = lastActivityAt(task);
  const saveState = updateTask.isPending ? 'Saving…' : updateTask.isError ? 'Couldn’t save' : null;

  function updateNotes(next: string) {
    setNotes(next);
    saved.current.notes = next;
    save({ description: next });
  }

  return (
    <View style={styles.panel}>
      <PanelTop
        onBack={onBack}
        onClose={onClose}
        onOpenFull={() => {
          onClose();
          router.push(`/task/${task.id}` as never);
        }}
        saveState={saveState}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        {task.space ? (
          <View style={styles.row}>
            <SpaceTag name={task.space.name} color={task.space.color} />
          </View>
        ) : null}

        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={flush}
          editable={writable}
          multiline
          placeholder="Action title"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="Title"
          style={styles.title}
        />

        {stale ? (
          <View style={styles.staleBanner}>
            <Ionicons name="hourglass-outline" size={15} color={colors.dueSoonInk} />
            <Text variant="meta" color={colors.dueSoonInk} style={styles.flex}>
              In progress with no updates for {quietDays} days
              {lastActivity
                ? ` (last activity ${formatActivityAge(lastActivity.toISOString())})`
                : ''}
              . Worth a nudge, or moving back to Not started.
            </Text>
          </View>
        ) : null}

        {writable ? (
          <PanelFields
            task={task}
            onStatus={(next) => save({ status: next })}
            onAssignees={(assignee_ids) => save({ assignee_ids })}
            onDueDate={(due_date) => save({ due_date })}
            onRepeat={(rule) =>
              save({
                repeat_unit: rule.unit,
                repeat_interval: rule.interval,
                repeat_weekday: rule.weekday,
              })
            }
          />
        ) : (
          <Text variant="meta" color={colors.inkFaint}>
            You can view this circle but not change its actions.
          </Text>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <FieldLabel>Notes</FieldLabel>
            {writable ? (
              <Pressable
                onPress={() => {
                  if (editingNotes) flush();
                  setEditingNotes((on) => !on);
                }}
                accessibilityRole="button"
              >
                <Text variant="meta" color={colors.brandDeep}>
                  {editingNotes ? 'Done' : 'Edit'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {editingNotes ? (
            <TextInput
              value={notes}
              onChangeText={setNotes}
              onBlur={flush}
              multiline
              autoFocus
              placeholder="Details, links, a checklist with - [ ]"
              placeholderTextColor={colors.inkFaint}
              style={styles.notesInput}
            />
          ) : notesWithoutChecklist(notes) ? (
            <Pressable onPress={() => writable && setEditingNotes(true)} disabled={!writable}>
              <MarkdownNotes markdown={notesWithoutChecklist(notes)} />
            </Pressable>
          ) : (
            <Text variant="body" color={colors.inkFaint}>
              No notes yet.
            </Text>
          )}
        </View>

        <View style={styles.section}>
          <FieldLabel>Sub-steps</FieldLabel>
          {steps.length === 0 && !writable ? (
            <Text variant="meta" color={colors.inkFaint}>
              No sub-steps.
            </Text>
          ) : null}
          {steps.map((step) => (
            <Pressable
              key={`${step.line}-${step.text}`}
              onPress={() => writable && updateNotes(toggleChecklistItem(notes, step.index))}
              disabled={!writable}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: step.done }}
              style={styles.step}
            >
              <Ionicons
                name={step.done ? 'checkmark-circle' : 'ellipse-outline'}
                size={19}
                color={step.done ? colors.brand : colors.inkFaint}
              />
              <Text
                variant="body"
                color={step.done ? colors.inkFaint : colors.ink}
                style={[styles.flex, step.done && styles.stepDone]}
              >
                {step.text}
              </Text>
            </Pressable>
          ))}
          {writable ? (
            <View style={styles.step}>
              <Ionicons name="add" size={19} color={colors.inkFaint} />
              <TextInput
                value={newStep}
                onChangeText={setNewStep}
                onSubmitEditing={() => {
                  if (!newStep.trim()) return;
                  updateNotes(addChecklistItem(notes, newStep));
                  setNewStep('');
                }}
                placeholder="Add a sub-step"
                placeholderTextColor={colors.inkFaint}
                returnKeyType="done"
                style={styles.stepInput}
              />
            </View>
          ) : null}
        </View>

        <TaskHandoffBlock taskId={task.id} userId={userId} fallback={task.latest_handoff} />

        <AgentLogSection taskId={task.id} userId={userId} canModerate={canManage(role)} />

        <PanelMedia taskId={task.id} spaceId={task.space_id} canWrite={writable} />

        <View style={styles.section}>
          <FieldLabel>Activity</FieldLabel>
          {activity.map((line) => (
            <View key={line.key} style={styles.activity}>
              <Ionicons name={line.icon} size={14} color={colors.inkFaint} />
              <Text variant="meta" color={colors.inkSoft} style={styles.flex}>
                {line.text}
              </Text>
              <Text variant="meta" color={colors.inkFaint}>
                {formatActivityAge(line.at)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: { flex: 1 },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(28, 24, 18, 0.42)',
  },
  floating: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    maxWidth: '100%',
    backgroundColor: colors.surface,
    shadowColor: '#1C1812',
    shadowOpacity: 0.28,
    shadowRadius: 32,
    shadowOffset: { width: -8, height: 0 },
    elevation: 16,
  },
  panel: { flex: 1, backgroundColor: colors.surface },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  iconBtn: { padding: spacing.xs },
  center: { padding: spacing.xxl, alignItems: 'center' },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 96 },
  row: { flexDirection: 'row' },
  title: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 23,
    lineHeight: 29,
    color: colors.ink,
    padding: 0,
  },
  staleBanner: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radii.button,
    backgroundColor: colors.dueSoonSurface,
    borderWidth: 1,
    borderColor: colors.dueSoonBorder,
  },
  section: { gap: spacing.sm },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 3,
  },
  stepDone: { textDecorationLine: 'line-through' },
  stepInput: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: spacing.xs,
  },
  notesInput: {
    minHeight: 140,
    fontFamily: fonts.bodyRegular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.button,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.md,
  },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
