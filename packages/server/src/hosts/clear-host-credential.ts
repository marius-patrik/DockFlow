import { store } from './credential-session';
import { keyOf } from './credential-session-key-of';

export function clearHostCredential(userId: string, hostId: number): void {
  store.delete(keyOf(userId, hostId));
}
