import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Pending workspace invite token (PLAN row 61): captured from an
 * invite link into session storage, accepted after sign-in or
 * claimed for sign-up admission, then cleared. Session storage
 * only — closing the tab drops a pending invite.
 */

export const INVITE_TOKEN_PREFIX = 'dfinv_';
const STORAGE_KEY = 'dockflow.pending-invite';

export interface InviteStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): InviteStorage | null {
  try {
    return window.sessionStorage;
  } catch (error) {
    ignoreCaughtError(
      'open invite storage',
      error,
      'private-mode session storage refusal drops the pending invite',
    );
    return null;
  }
}

export function pendingInviteToken(
  storage: InviteStorage | null = defaultStorage(),
): string | null {
  const token = storage?.getItem(STORAGE_KEY)?.trim();
  return token?.startsWith(INVITE_TOKEN_PREFIX) ? token : null;
}

export function setPendingInviteToken(
  token: string,
  storage: InviteStorage | null = defaultStorage(),
): void {
  storage?.setItem(STORAGE_KEY, token);
}

export function clearPendingInviteToken(storage: InviteStorage | null = defaultStorage()): void {
  storage?.removeItem(STORAGE_KEY);
}
