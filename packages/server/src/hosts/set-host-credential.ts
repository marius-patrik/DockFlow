import { type HostCredential, store, TTL_MS } from './credential-session';
import { keyOf } from './credential-session-key-of';

export function setHostCredential(
  userId: string,
  hostId: number,
  credential: HostCredential,
): void {
  store.set(keyOf(userId, hostId), { credential, expiresAt: Date.now() + TTL_MS });
}
