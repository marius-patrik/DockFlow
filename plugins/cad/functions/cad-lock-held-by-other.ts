import type { CadCollabLock, CadCollaborationState } from './collaboration';

export function cadLockHeldByOther(
  state: CadCollaborationState,
  userId: string,
  now = new Date(),
): CadCollabLock | null {
  if (!state.lock) return null;
  if (new Date(state.lock.expiresAt).getTime() <= now.getTime()) return null;
  return state.lock.userId === userId ? null : state.lock;
}
