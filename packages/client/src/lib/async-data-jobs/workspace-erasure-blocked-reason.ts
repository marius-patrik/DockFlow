/**
 * Why workspace erasure is not yet offerable in the UI, mirroring
 * the server refusals (`workspaceErasureRefusal`): owner-only,
 * shared workspaces only (a personal workspace is account
 * erasure), and the slug re-typed exactly. The server re-checks
 * all three at queue time and again at job execution — this only
 * keeps the surface from offering an action that only fails.
 */
export function workspaceErasureBlockedReason(input: {
  role: string;
  kind: string;
  slug: string;
  confirmSlug: string;
}): 'not-owner' | 'personal' | 'slug-mismatch' | null {
  if (input.role !== 'owner') return 'not-owner';
  if (input.kind === 'personal') return 'personal';
  if (input.confirmSlug.trim() !== input.slug) return 'slug-mismatch';
  return null;
}
