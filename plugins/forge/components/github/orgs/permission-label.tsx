import { REPO_PERMISSIONS } from './org-types';

/** Team repo permission may arrive as a name or GitHub's boolean map. */
export function permissionLabel(permissions: unknown): string {
  if (typeof permissions === 'string') return permissions;
  if (permissions && typeof permissions === 'object') {
    const map = permissions as Record<string, unknown>;
    for (const permission of [...REPO_PERMISSIONS].reverse()) {
      if (map[permission]) return permission;
    }
  }
  return 'pull';
}
