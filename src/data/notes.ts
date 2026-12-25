import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { patchNote, sortNotes, withoutNote, type Note } from '@/lib/notes';
import { qk } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type NoteRow = {
  id: string;
  space_id: string;
  created_by: string | null;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

const NOTE_SELECT = 'id, space_id, created_by, title, body, pinned, created_at, updated_at';

function mapNoteRow(row: NoteRow): Note {
  return {
    id: row.id,
    spaceId: row.space_id,
    createdBy: row.created_by,
    title: row.title,
    body: row.body,
    pinned: row.pinned,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function useNotes(spaceId: string) {
  return useQuery({
    queryKey: qk.notes(spaceId),
    enabled: spaceId !== 'all' && spaceId.length > 0,
    queryFn: async (): Promise<Note[]> => {
      const { data, error } = await supabase
        .from('notes')
        .select(NOTE_SELECT)
        .eq('space_id', spaceId)
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return sortNotes((data ?? []).map((row) => mapNoteRow(row as NoteRow)));
    },
  });
}

export function useNote(noteId: string) {
  return useQuery({
    queryKey: qk.note(noteId),
    enabled: noteId.length > 0,
    queryFn: async (): Promise<Note | null> => {
      const { data, error } = await supabase
        .from('notes')
        .select(NOTE_SELECT)
        .eq('id', noteId)
        .maybeSingle();
      if (error) throw error;
      return data ? mapNoteRow(data as NoteRow) : null;
    },
  });
}

function patchNotes(qc: QueryClient, spaceId: string, map: (notes: Note[]) => Note[]) {
  const key = qk.notes(spaceId);
  const current = qc.getQueryData<Note[]>(key);
  if (!current) return;
  const next = map(current);
  if (next !== current) qc.setQueryData(key, next);
}

export function useCreateNote(spaceId: string) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (_?: void): Promise<Note> => {
      const { data, error } = await supabase
        .from('notes')
        .insert({
          space_id: spaceId,
          title: '',
          body: '',
          created_by: userId,
        })
        .select(NOTE_SELECT)
        .single();
      if (error) throw error;
      return mapNoteRow(data as NoteRow);
    },
    onSuccess: (note) => {
      qc.setQueryData(qk.note(note.id), note);
      patchNotes(qc, spaceId, (notes) => sortNotes([note, ...notes.filter((item) => item.id !== note.id)]));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.notes(spaceId) });
    },
  });
}

export function useUpdateNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      spaceId: string;
      title?: string;
      body?: string;
      pinned?: boolean;
    }): Promise<Note> => {
      const patch: { title?: string; body?: string; pinned?: boolean } = {};
      if (input.title !== undefined) patch.title = input.title;
      if (input.body !== undefined) patch.body = input.body;
      if (input.pinned !== undefined) patch.pinned = input.pinned;
      const { data, error } = await supabase
        .from('notes')
        .update(patch)
        .eq('id', input.id)
        .select(NOTE_SELECT)
        .single();
      if (error) throw error;
      return mapNoteRow(data as NoteRow);
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: qk.notes(input.spaceId) });
      const now = new Date().toISOString();
      patchNotes(qc, input.spaceId, (notes) =>
        sortNotes(
          patchNote(notes, input.id, {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.body !== undefined ? { body: input.body } : {}),
            ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
            updatedAt: now,
          }),
        ),
      );
      const current = qc.getQueryData<Note | null>(qk.note(input.id));
      if (current) {
        qc.setQueryData(qk.note(input.id), {
          ...current,
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.body !== undefined ? { body: input.body } : {}),
          ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
          updatedAt: now,
        });
      }
    },
    onSuccess: (note) => {
      qc.setQueryData(qk.note(note.id), note);
      patchNotes(qc, note.spaceId, (notes) =>
        sortNotes(notes.some((item) => item.id === note.id) ? patchNote(notes, note.id, note) : [note, ...notes]),
      );
    },
    onSettled: (_note, _error, input) => {
      void qc.invalidateQueries({ queryKey: qk.notes(input.spaceId) });
      void qc.invalidateQueries({ queryKey: qk.note(input.id) });
    },
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; spaceId: string }) => {
      const { error } = await supabase.from('notes').delete().eq('id', input.id);
      if (error) throw error;
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: qk.notes(input.spaceId) });
      patchNotes(qc, input.spaceId, (notes) => withoutNote(notes, input.id));
      qc.removeQueries({ queryKey: qk.note(input.id) });
    },
    onSettled: (_data, _error, input) => {
      void qc.invalidateQueries({ queryKey: qk.notes(input.spaceId) });
    },
  });
}
