import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import { qk } from '@/lib/queryClient';
import {
  cleanSubstepInstruction,
  cleanSubstepTitle,
  countsFromSteps,
  getNextSubstepTitle,
  patchSubstepList,
  positionAtEnd,
  sortSubsteps,
  substepMediaPath,
  type Substep,
  type SubstepMedia,
  type SubstepMediaType,
} from '@/lib/substeps';
import { supabase } from '@/lib/supabase';
import { toWebSafeJpeg } from '@/lib/webSafeImage';
import { useAuth } from '@/providers/AuthProvider';

const BUCKET = 'task-media';

export function substepsKey(taskId: string) {
  return ['substeps', taskId] as const;
}

type StepRow = Omit<Substep, 'media'> & {
  media: { id: string; substep_id: string; path: string; media_type: string; created_at: string }[] | null;
};

const STEP_SELECT =
  'id, task_id, title, instruction, done, position, done_at, done_by, created_at, media:task_substep_media(id, substep_id, path, media_type, created_at)';

async function loadSubsteps(taskId: string): Promise<Substep[]> {
  const { data, error } = await supabase.from('task_substeps').select(STEP_SELECT).eq('task_id', taskId);
  if (error) throw error;
  const rows = (data ?? []) as unknown as StepRow[];
  const paths = rows.flatMap((row) => (row.media ?? []).map((item) => item.path));
  const urlByPath = new Map<string, string | null>();
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls([...new Set(paths)], 60 * 60);
    for (const item of signed ?? []) if (item.path) urlByPath.set(item.path, item.signedUrl);
  }
  return sortSubsteps(
    rows.map((row) => ({
      ...row,
      media: [...(row.media ?? [])]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map(
          (item): SubstepMedia => ({
            id: item.id,
            substep_id: item.substep_id,
            path: item.path,
            media_type: item.media_type === 'video' ? 'video' : 'image',
            url: urlByPath.get(item.path) ?? null,
          }),
        ),
    })),
  );
}

export function useSubsteps(taskId: string, enabled = true) {
  return useQuery({
    queryKey: substepsKey(taskId),
    enabled: Boolean(taskId) && enabled,
    queryFn: () => loadSubsteps(taskId),
  });
}

/** Keep the card counters in step with an optimistic change. */
function writeCounts(qc: QueryClient, taskId: string, steps: Substep[]) {
  const counts = { ...countsFromSteps(steps), next_substep_title: getNextSubstepTitle(steps) };
  const apply = (data: unknown): unknown => {
    if (Array.isArray(data)) {
      return data.map((item) =>
        item && typeof item === 'object' && (item as { id?: string }).id === taskId ? { ...item, ...counts } : item,
      );
    }
    if (data && typeof data === 'object' && (data as { id?: string }).id === taskId) return { ...data, ...counts };
    return data;
  };
  qc.setQueriesData({ queryKey: ['tasks'] }, apply);
  qc.setQueriesData({ queryKey: qk.task(taskId) }, apply);
}

function refresh(qc: QueryClient, taskId: string) {
  qc.invalidateQueries({ queryKey: substepsKey(taskId) });
  qc.invalidateQueries({ queryKey: qk.task(taskId) });
  qc.invalidateQueries({ queryKey: ['tasks'] });
}

/** Optimistically patch one step, then sync with the server. */
function useStepPatch<TInput extends { id: string }>(
  taskId: string,
  toPatch: (input: TInput) => Partial<Substep>,
  write: (input: TInput) => Promise<void>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: write,
    onMutate: async (input: TInput) => {
      await qc.cancelQueries({ queryKey: substepsKey(taskId) });
      const before = qc.getQueryData<Substep[]>(substepsKey(taskId));
      const next = patchSubstepList(before, input.id, toPatch(input));
      if (next) {
        const sorted = sortSubsteps(next);
        qc.setQueryData(substepsKey(taskId), sorted);
        writeCounts(qc, taskId, sorted);
      }
      return { before };
    },
    onError: (_error, _input, context) => {
      if (context?.before) {
        qc.setQueryData(substepsKey(taskId), context.before);
        writeCounts(qc, taskId, context.before);
      }
    },
    onSettled: () => refresh(qc, taskId),
  });
}

export function useToggleSubstep(taskId: string) {
  return useStepPatch<{ id: string; done: boolean }>(
    taskId,
    ({ done }) => ({ done }),
    async ({ id, done }) => {
      const { error } = await supabase.from('task_substeps').update({ done }).eq('id', id);
      if (error) throw error;
    },
  );
}

export function useEditSubstep(taskId: string) {
  return useStepPatch<{ id: string; title?: string; instruction?: string | null }>(
    taskId,
    ({ title, instruction }) => ({
      ...(title !== undefined ? { title: cleanSubstepTitle(title) ?? undefined } : {}),
      ...(instruction !== undefined ? { instruction: cleanSubstepInstruction(instruction) } : {}),
    }),
    async ({ id, title, instruction }) => {
      const patch: { title?: string; instruction?: string | null } = {};
      if (title !== undefined) {
        const clean = cleanSubstepTitle(title);
        if (!clean) throw new Error('A sub-step needs a title');
        patch.title = clean;
      }
      if (instruction !== undefined) patch.instruction = cleanSubstepInstruction(instruction);
      if (Object.keys(patch).length === 0) return;
      const { error } = await supabase.from('task_substeps').update(patch).eq('id', id);
      if (error) throw error;
    },
  );
}

export function useMoveSubstep(taskId: string) {
  return useStepPatch<{ id: string; position: number }>(
    taskId,
    ({ position }) => ({ position }),
    async ({ id, position }) => {
      const { error } = await supabase.from('task_substeps').update({ position }).eq('id', id);
      if (error) throw error;
    },
  );
}

export function useAddSubstep(taskId: string, spaceId: string) {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: async (input: { title: string; instruction?: string | null }) => {
      const title = cleanSubstepTitle(input.title);
      if (!title) throw new Error('A sub-step needs a title');
      const current = qc.getQueryData<Substep[]>(substepsKey(taskId)) ?? [];
      const { error } = await supabase.from('task_substeps').insert({
        task_id: taskId,
        space_id: spaceId,
        title,
        instruction: cleanSubstepInstruction(input.instruction),
        position: positionAtEnd(current),
        created_by: userId,
      });
      if (error) throw error;
    },
    onSettled: () => refresh(qc, taskId),
  });
}

export function useDeleteSubstep(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (step: Pick<Substep, 'id' | 'media'>) => {
      for (const item of step.media) await removeMediaFile(item);
      const { error } = await supabase.from('task_substeps').delete().eq('id', step.id);
      if (error) throw error;
    },
    onMutate: async (step) => {
      await qc.cancelQueries({ queryKey: substepsKey(taskId) });
      const before = qc.getQueryData<Substep[]>(substepsKey(taskId));
      if (before) {
        const next = before.filter((item) => item.id !== step.id);
        qc.setQueryData(substepsKey(taskId), next);
        writeCounts(qc, taskId, next);
      }
      return { before };
    },
    onError: (_error, _step, context) => {
      if (context?.before) qc.setQueryData(substepsKey(taskId), context.before);
    },
    onSettled: () => refresh(qc, taskId),
  });
}

/**
 * Repeating actions share one file across occurrences. Remove it only when
 * this is the last row that points at it; when the check fails, keep it.
 */
async function removeMediaFile(item: Pick<SubstepMedia, 'id' | 'path'>) {
  const { data: shared, error } = await supabase.rpc('substep_media_path_in_use', {
    p_path: item.path,
    p_except_id: item.id,
  });
  if (!error && !shared) await supabase.storage.from(BUCKET).remove([item.path]);
}

export function useAddSubstepMedia(taskId: string, spaceId: string) {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      substepId: string;
      uri: string;
      mediaType: SubstepMediaType;
      width?: number;
      height?: number;
    }) => {
      let uri = input.uri;
      let ext = '';
      if (input.mediaType === 'image') {
        // HEIC from iPhones doesn't render in most browsers; always store JPEG.
        const safe = await toWebSafeJpeg(uri, { width: input.width, height: input.height });
        uri = safe.uri;
        if (safe.converted) ext = 'jpg';
      }
      if (!ext) {
        const guess = uri.split('.').pop()?.split('?')[0]?.toLowerCase() || '';
        ext = guess && guess.length <= 4 ? guess : input.mediaType === 'video' ? 'mp4' : 'jpg';
      }
      const path = substepMediaPath(spaceId, taskId, Crypto.randomUUID(), ext);
      const contentType =
        input.mediaType === 'video'
          ? `video/${ext === 'mov' ? 'quicktime' : ext}`
          : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      const body = await fetch(uri).then((response) => response.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, body, { contentType, upsert: false });
      if (uploadError) throw uploadError;
      const { error } = await supabase.from('task_substep_media').insert({
        substep_id: input.substepId,
        task_id: taskId,
        space_id: spaceId,
        path,
        media_type: input.mediaType,
        created_by: userId,
      });
      if (error) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: substepsKey(taskId) }),
  });
}

export function useDeleteSubstepMedia(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: Pick<SubstepMedia, 'id' | 'path'>) => {
      await removeMediaFile(item);
      const { error } = await supabase.from('task_substep_media').delete().eq('id', item.id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: substepsKey(taskId) }),
  });
}
