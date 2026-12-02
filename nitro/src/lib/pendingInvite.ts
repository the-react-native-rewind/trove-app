import { storage } from '@/platform/storage';

const KEY = 'trove.pendingInvite';

export async function rememberPendingInvite(token: string): Promise<void> {
  await storage.setItem(KEY, token);
}

export async function readPendingInvite(): Promise<string | null> {
  return storage.getItem(KEY);
}

export async function clearPendingInvite(): Promise<void> {
  await storage.removeItem(KEY);
}
