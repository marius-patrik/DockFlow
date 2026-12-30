import { type HostCredential, store } from './credential-session';
import { keyOf } from './credential-session-key-of';

export function getHostCredential(userId: string, hostId: number): HostCredential | null {
  const entry = store.get(keyOf(userId, hostId));
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(keyOf(userId, hostId));
    return null;
  }
  return entry.credential;
}
