import type { CadCollaborationState, CadCollabRole } from './collaboration';

/** Effective role for an account: owner is admin, else the share, else null. */
export function cadCollabRoleFor(
  state: CadCollaborationState,
  user: { id: string; email?: string | null },
): CadCollabRole | null {
  if (user.id === state.ownerId) return 'admin';
  const email = user.email?.toLowerCase();
  const share = state.shares.find(
    (s) => s.userId === user.id || (email !== undefined && s.email === email),
  );
  return share?.role ?? null;
}
