import { defaultStorage } from './pending-invite-token-default-storage';

export const INVITE_TOKEN_PREFIX = 'dfinv_';

export const STORAGE_KEY = 'dockflow.pending-invite';

export interface InviteStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export function pendingInviteToken(
  storage: InviteStorage | null = defaultStorage(),
): string | null {
  const token = storage?.getItem(STORAGE_KEY)?.trim();
  return token?.startsWith(INVITE_TOKEN_PREFIX) ? token : null;
}
