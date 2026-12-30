/**
 * Pending-after-sign-in storage for deep links (PLAN row 23, plan
 * custom-links.md "Auth first"): a server-action link opened without a
 * session is held here (sessionStorage, so it survives the sign-in
 * flow in the same tab but never outlives it) and drained by
 * DeepLinkHost once a session exists. Local `ui.*` intents are not
 * held — they need no session and the shell is usable signed out.
 */
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export const PENDING_DEEP_LINKS_KEY = 'dockflow.pendingDeepLinks';

export interface DeepLinkStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): DeepLinkStorage | null {
  try {
    return window.sessionStorage;
  } catch (error) {
    ignoreCaughtError(
      'open pending deep-link storage',
      error,
      'private-mode session storage refusal drops held deep links',
    );
    return null;
  }
}

function readQueue(storage: DeepLinkStorage | null): string[] {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(PENDING_DEEP_LINKS_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : [];
  } catch (error) {
    ignoreCaughtError(
      'read pending deep links',
      error,
      'corrupt held-link queue reads as empty; links can be reopened',
    );
    return [];
  }
}

/** Hold one raw link until sign-in. Returns false when storage is unavailable. */
export function enqueuePendingDeepLink(
  raw: string,
  storage: DeepLinkStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PENDING_DEEP_LINKS_KEY, JSON.stringify([...readQueue(storage), raw]));
    return true;
  } catch (error) {
    ignoreCaughtError(
      'hold pending deep link',
      error,
      'storage refusal returns false so the caller reports the link not held',
    );
    return false;
  }
}

/** Drain every held link (oldest first), clearing the queue. */
export function takePendingDeepLinks(storage: DeepLinkStorage | null = defaultStorage()): string[] {
  const queue = readQueue(storage);
  try {
    storage?.removeItem(PENDING_DEEP_LINKS_KEY);
  } catch {
    // A queue that cannot be cleared still drains once here; the next
    // drain would repeat it, which the confirmation sheet re-gates.
  }
  return queue;
}
