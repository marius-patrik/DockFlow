import { type InviteStorage, STORAGE_KEY } from './pending-invite-token';
import { defaultStorage } from './pending-invite-token-default-storage';

export function clearPendingInviteToken(storage: InviteStorage | null = defaultStorage()): void {
  storage?.removeItem(STORAGE_KEY);
}
