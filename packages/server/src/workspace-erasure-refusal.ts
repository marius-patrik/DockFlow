import type { WorkspaceErasureRefusal } from './workspace-data';

/**
 * Fail-closed erasure guard: owner role, shared workspace only
 * (personal-workspace erasure is account erasure, a separate
 * pipeline), and the caller re-typed the exact slug — the two-step
 * confirmation destructive MCP tools require.
 */
export function workspaceErasureRefusal(input: {
  role: string | null;
  kind: string;
  slug: string;
  confirmSlug: string;
}): WorkspaceErasureRefusal | null {
  if (input.role !== 'owner') return 'not-owner';
  if (input.kind === 'personal') return 'personal-workspace';
  if (input.confirmSlug !== input.slug) return 'slug-mismatch';
  return null;
}
