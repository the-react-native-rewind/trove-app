import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crypto } from 'app-crypto';
import { pickFromLibrary } from '@/platform/imagePicker';
import { alertDialog } from '@/lib/dialog';
import { qk } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import { toWebSafeJpeg } from '@/lib/webSafeImage';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';

const AVATAR_BUCKET = 'avatars';

export function useProfile() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: qk.profile(userId ?? 'none'),
    enabled: !!userId,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

type ProfilePatch = {
  display_name?: string;
  avatar_url?: string | null;
  my_week_enabled?: boolean;
  goals_enabled?: boolean;
  evening_starts_at?: string;
  focus_minutes?: number;
};

export function useUpdateProfile() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ProfilePatch) => {
      const patch: ProfilePatch = {};
      if (input.display_name !== undefined) patch.display_name = input.display_name.trim();
      if (input.avatar_url !== undefined) patch.avatar_url = input.avatar_url;
      if (input.my_week_enabled !== undefined) patch.my_week_enabled = input.my_week_enabled;
      if (input.goals_enabled !== undefined) patch.goals_enabled = input.goals_enabled;
      if (input.evening_starts_at !== undefined) patch.evening_starts_at = input.evening_starts_at;
      if (input.focus_minutes !== undefined) patch.focus_minutes = input.focus_minutes;
      const { error } = await supabase.from('profiles').update(patch).eq('id', userId!);
      if (error) throw error;
    },
    onMutate: async (input) => {
      if (!userId) return;
      const key = qk.profile(userId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Profile | null>(key);
      qc.setQueryData<Profile | null>(key, (current) => {
        if (!current) return current;
        return {
          ...current,
          ...(input.display_name !== undefined ? { display_name: input.display_name.trim() } : {}),
          ...(input.avatar_url !== undefined ? { avatar_url: input.avatar_url } : {}),
          ...(input.my_week_enabled !== undefined ? { my_week_enabled: input.my_week_enabled } : {}),
          ...(input.goals_enabled !== undefined ? { goals_enabled: input.goals_enabled } : {}),
          ...(input.evening_starts_at !== undefined ? { evening_starts_at: input.evening_starts_at } : {}),
          ...(input.focus_minutes !== undefined ? { focus_minutes: input.focus_minutes } : {}),
        };
      });
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (userId && context?.previous !== undefined) {
        qc.setQueryData(qk.profile(userId), context.previous);
      }
    },
    onSettled: () => {
      if (userId) qc.invalidateQueries({ queryKey: qk.profile(userId) });
    },
  });
}

/** Open the library picker for a square profile photo. Returns null if denied or cancelled. */
export async function pickAvatarImage(): Promise<string | null> {
  const asset = await pickFromLibrary({ media: ['image'], squareCrop: true });
  return asset ? asset.uri : null;
}

async function uploadAvatar(userId: string, pickedUri: string): Promise<string> {
  // Store JPEG so iPhone HEIC avatars show up in every browser.
  const safe = await toWebSafeJpeg(pickedUri);
  const uri = safe.uri;
  const extGuess = uri.split('.').pop()?.split('?')[0]?.toLowerCase() || '';
  const ext = safe.converted ? 'jpg' : extGuess && extGuess.length <= 4 ? extGuess : 'jpg';
  const contentType = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  const path = `${userId}/${Crypto.randomUUID()}.${ext}`;

  const arrayBuffer = await fetch(uri).then((r) => r.arrayBuffer());
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, arrayBuffer, { contentType, upsert: true });
  if (error) throw error;

  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Upload a picked image to the avatars bucket and save it as the profile photo. */
export function useUploadAvatar() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (uri: string) => {
      if (!userId) throw new Error('Not signed in');
      const publicUrl = await uploadAvatar(userId, uri);
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', userId);
      if (error) throw error;
      return publicUrl;
    },
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: qk.profile(userId) });
      // Avatar is embedded in task and roster queries too.
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['roster'] });
    },
  });
}
