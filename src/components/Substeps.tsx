import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import Toast from 'react-native-toast-message';

import { FieldLabel } from './form';
import { TaskMediaStrip } from './TaskMediaStrip';
import { Text } from './ui/Text';
import { pickMedia, type Attachment } from '@/data/attachments';
import {
  useAddSubstep,
  useAddSubstepMedia,
  useDeleteSubstep,
  useDeleteSubstepMedia,
  useEditSubstep,
  useMoveSubstep,
  useSubsteps,
  useToggleSubstep,
} from '@/data/substeps';
import { confirmDialog } from '@/lib/dialog';
import {
  allSubstepsDone,
  hasSubstepDetail,
  positionAfterMove,
  substepCardLabel,
  substepProgressLabel,
  type Substep,
  type SubstepCounts,
} from '@/lib/substeps';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

function oops(text1: string) {
  Toast.show({ type: 'error', text1, text2: 'Please try again.' });
}

/** "2/5 steps" on a card, plus the next open step. Renders nothing when the action has no sub-steps. */
export function SubstepProgress({
  task,
  textStyle,
  iconSize = 13,
}: {
  task: SubstepCounts;
  textStyle?: TextStyle;
  iconSize?: number;
}) {
  const label = substepProgressLabel(task);
  if (!label) return null;
  const complete = allSubstepsDone(task);
  const nextTitle = complete ? null : task.next_substep_title?.trim() || null;
  const ink = complete ? colors.brand : colors.inkFaint;
  const cardLabel = substepCardLabel(task) ?? label;
  return (
    <View
      style={[styles.progress, nextTitle ? styles.progressWithNext : null]}
      accessibilityLabel={`${cardLabel} done`}
    >
      <Ionicons name={complete ? 'checkbox' : 'checkbox-outline'} size={iconSize} color={ink} />
      <Text
        variant="meta"
        color={complete ? colors.brand : colors.inkSoft}
        style={[textStyle, styles.progressCount, { color: complete ? colors.brand : colors.inkSoft }]}
      >
        {label}
      </Text>
      {nextTitle ? (
        <Text
          variant="meta"
          color={colors.inkSoft}
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[textStyle, styles.progressNext, { color: colors.inkSoft }]}
        >
          · {nextTitle}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The sub-steps of one action, shared by the phone task page and the
 * desktop side panel. A plain step is one line. Tapping a step opens it to
 * show its instruction and photos or videos; writers can edit, reorder and
 * delete it there.
 */
export function SubstepsSection({
  taskId,
  spaceId,
  writable,
}: {
  taskId: string;
  spaceId: string;
  writable: boolean;
}) {
  const { data: steps = [], isLoading, isError } = useSubsteps(taskId);
  const addStep = useAddSubstep(taskId, spaceId);
  const toggle = useToggleSubstep(taskId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const done = steps.filter((step) => step.done).length;

  function add() {
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    addStep.mutate({ title }, { onError: () => oops('Couldn’t add that sub-step') });
  }

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <FieldLabel>Sub-steps</FieldLabel>
        {steps.length > 0 ? (
          <Text variant="meta" color={colors.inkFaint}>
            {done}/{steps.length}
          </Text>
        ) : null}
      </View>

      {isLoading ? <ActivityIndicator color={colors.brand} style={styles.loading} /> : null}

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
        <View style={styles.addRow}>
          <Ionicons name="add" size={20} color={colors.inkFaint} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            blurOnSubmit={false}
            placeholder="Add a sub-step"
            placeholderTextColor={colors.inkFaint}
            returnKeyType="done"
            accessibilityLabel="Add a sub-step"
            style={styles.addInput}
          />
          {draft.trim() ? (
            <Pressable onPress={add} accessibilityRole="button" hitSlop={8}>
              <Text variant="meta" color={colors.brandDeep}>
                Add
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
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
  step: Substep;
  index: number;
  steps: Substep[];
  taskId: string;
  spaceId: string;
  writable: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onToggleDone: () => void;
}) {
  const detail = hasSubstepDetail(step);
  const expandable = detail || writable;
  const photos = step.media.filter((item) => item.media_type === 'image').length;
  const videos = step.media.length - photos;

  return (
    <View style={[styles.step, open && styles.stepOpen]}>
      <View style={styles.stepLine}>
        <Pressable
          onPress={onToggleDone}
          disabled={!writable}
          hitSlop={8}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: step.done, disabled: !writable }}
          accessibilityLabel={step.title}
        >
          <Ionicons
            name={step.done ? 'checkmark-circle' : 'ellipse-outline'}
            size={22}
            color={step.done ? colors.brand : colors.inkFaint}
          />
        </Pressable>
        <Pressable
          onPress={expandable ? onToggleOpen : writable ? onToggleDone : undefined}
          disabled={!expandable && !writable}
          accessibilityRole="button"
          accessibilityState={{ expanded: expandable ? open : undefined }}
          accessibilityHint={expandable ? (open ? 'Hides the details' : 'Shows how to do it') : undefined}
          style={styles.stepMain}
        >
          <Text
            variant="body"
            color={step.done ? colors.inkFaint : colors.ink}
            style={[styles.flex, step.done && styles.stepDone]}
            numberOfLines={open ? undefined : 2}
          >
            {step.title}
          </Text>
          {!open && step.instruction ? (
            <Ionicons name="document-text-outline" size={14} color={colors.inkFaint} />
          ) : null}
          {!open && photos > 0 ? <MediaCount icon="image-outline" count={photos} /> : null}
          {!open && videos > 0 ? <MediaCount icon="videocam-outline" count={videos} /> : null}
          {detail || open ? (
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.inkFaint} />
          ) : null}
        </Pressable>
      </View>

      {open ? (
        <SubstepDetail step={step} index={index} steps={steps} taskId={taskId} spaceId={spaceId} writable={writable} />
      ) : null}
    </View>
  );
}

function MediaCount({ icon, count }: { icon: keyof typeof Ionicons.glyphMap; count: number }) {
  return (
    <View style={styles.mediaCount}>
      <Ionicons name={icon} size={14} color={colors.inkFaint} />
      {count > 1 ? (
        <Text variant="meta" color={colors.inkFaint}>
          {count}
        </Text>
      ) : null}
    </View>
  );
}

function SubstepDetail({
  step,
  index,
  steps,
  taskId,
  spaceId,
  writable,
}: {
  step: Substep;
  index: number;
  steps: Substep[];
  taskId: string;
  spaceId: string;
  writable: boolean;
}) {
  const edit = useEditSubstep(taskId);
  const move = useMoveSubstep(taskId);
  const remove = useDeleteSubstep(taskId);
  const addMedia = useAddSubstepMedia(taskId, spaceId);
  const removeMedia = useDeleteSubstepMedia(taskId);
  const [editing, setEditing] = useState(writable && !hasSubstepDetail(step));
  const [title, setTitle] = useState(step.title);
  const [instruction, setInstruction] = useState(step.instruction ?? '');

  function startEditing() {
    setTitle(step.title);
    setInstruction(step.instruction ?? '');
    setEditing(true);
  }

  const media: Attachment[] = step.media.map((item) => ({
    id: item.id,
    path: item.path,
    media_type: item.media_type,
    url: item.url,
  }));

  function save() {
    const patch: { id: string; title?: string; instruction?: string | null } = { id: step.id };
    if (title.trim() && title.trim() !== step.title) patch.title = title;
    if ((instruction.trim() || null) !== (step.instruction ?? null)) patch.instruction = instruction;
    if (patch.title === undefined && patch.instruction === undefined) return;
    edit.mutate(patch, { onError: () => oops('Couldn’t save that sub-step') });
  }

  function shift(direction: -1 | 1) {
    const position = positionAfterMove(steps, index, direction);
    if (position === null) return;
    move.mutate({ id: step.id, position }, { onError: () => oops('Couldn’t move that sub-step') });
  }

  async function pick() {
    const picked = await pickMedia();
    if (!picked) return;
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
    );
  }

  async function confirmRemove() {
    const ok = await confirmDialog({
      title: 'Delete sub-step',
      message: `Delete “${step.title}”${step.media.length ? ' and its media' : ''}?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (ok) remove.mutate(step, { onError: () => oops('Couldn’t delete that sub-step') });
  }

  async function confirmRemoveMedia(item: Attachment) {
    const ok = await confirmDialog({
      title: 'Remove media',
      message: 'Remove this from the sub-step?',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (ok) removeMedia.mutate(item, { onError: () => oops('Couldn’t remove that') });
  }

  if (editing) {
    return (
      <View style={styles.detail}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={save}
          placeholder="Sub-step"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="Sub-step title"
          style={styles.titleInput}
        />
        <TextInput
          value={instruction}
          onChangeText={setInstruction}
          onBlur={save}
          multiline
          placeholder="How to do it (optional)"
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel="Instruction"
          style={styles.instructionInput}
        />
        <View style={styles.thumbs}>
          {media.map((item) => (
            <View key={item.id} style={styles.thumb}>
              {item.media_type === 'image' && item.url ? (
                <Image source={{ uri: item.url }} style={styles.thumbMedia} contentFit="cover" />
              ) : (
                <View style={[styles.thumbMedia, styles.thumbVideo]}>
                  <Ionicons name="videocam" size={20} color={colors.inkSoft} />
                </View>
              )}
              <Pressable
                onPress={() => confirmRemoveMedia(item)}
                accessibilityRole="button"
                accessibilityLabel="Remove media"
                hitSlop={6}
                style={styles.thumbRemove}
              >
                <Ionicons name="close" size={14} color={colors.onBrand} />
              </Pressable>
            </View>
          ))}
          <Pressable
            onPress={pick}
            disabled={addMedia.isPending}
            accessibilityRole="button"
            accessibilityLabel="Add photo or video"
            style={[styles.thumb, styles.addThumb]}
          >
            {addMedia.isPending ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <>
                <Ionicons name="camera-outline" size={20} color={colors.brand} />
                <Text variant="meta" color={colors.brand}>
                  Add
                </Text>
              </>
            )}
          </Pressable>
        </View>
        <View style={styles.actions}>
          <IconAction icon="arrow-up" label="Move up" disabled={index === 0} onPress={() => shift(-1)} />
          <IconAction
            icon="arrow-down"
            label="Move down"
            disabled={index === steps.length - 1}
            onPress={() => shift(1)}
          />
          <IconAction icon="trash-outline" label="Delete sub-step" danger onPress={confirmRemove} />
          <View style={styles.flex} />
          <Pressable
            onPress={() => {
              save();
              setEditing(false);
            }}
            accessibilityRole="button"
            style={styles.doneButton}
          >
            <Text variant="meta" color={colors.onBrand}>
              Done
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.detail}>
      {step.instruction ? (
        <Text variant="body" color={colors.inkSoft}>
          {step.instruction}
        </Text>
      ) : null}
      {media.length > 0 ? (
        <View style={styles.mediaFrame}>
          <TaskMediaStrip items={media} maxHeight={360} />
        </View>
      ) : null}
      {writable ? (
        <Pressable onPress={startEditing} accessibilityRole="button" style={styles.editLink}>
          <Ionicons name="create-outline" size={14} color={colors.brandDeep} />
          <Text variant="meta" color={colors.brandDeep}>
            Edit sub-step
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function IconAction({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={[styles.iconAction, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={17} color={danger ? colors.priorityHigh : colors.inkSoft} />
    </Pressable>
  );
}

const THUMB = 64;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  loading: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  progressWithNext: { flexShrink: 1, minWidth: 0 },
  progressCount: { flexShrink: 0 },
  progressNext: { flexShrink: 1, minWidth: 0 },
  step: { borderRadius: radii.button },
  stepOpen: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginVertical: spacing.xs,
  },
  stepLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
  },
  stepMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  stepDone: { textDecorationLine: 'line-through' },
  mediaCount: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  detail: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md, paddingLeft: 38 },
  mediaFrame: { borderRadius: radii.button, overflow: 'hidden' },
  editLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  titleInput: {
    fontFamily: fonts.bodyMedium,
    fontSize: 15.5,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  instructionInput: {
    minHeight: 72,
    fontFamily: fonts.bodyRegular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radii.sm,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  thumbMedia: { width: '100%', height: '100%' },
  thumbVideo: { alignItems: 'center', justifyContent: 'center' },
  thumbRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(28, 24, 18, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addThumb: { alignItems: 'center', justifyContent: 'center', gap: 2, borderStyle: 'dashed' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconAction: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  disabled: { opacity: 0.4 },
  doneButton: {
    backgroundColor: colors.brand,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  addInput: {
    flex: 1,
    fontFamily: fonts.bodyRegular,
    fontSize: 15.5,
    color: colors.ink,
    paddingVertical: spacing.sm,
  },
});
