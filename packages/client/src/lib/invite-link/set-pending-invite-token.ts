import { type InviteStorage, STORAGE_KEY } from './pending-invite-token';
import { defaultStorage } from './pending-invite-token-default-storage';

export function setPendingInviteToken(
  token: string,
  storage: InviteStorage | null = defaultStorage(),
): void {
  storage?.setItem(STORAGE_KEY, token);
}
