import path from 'node:path';
import { WORKSPACE_ROOT } from '../workspace-path';

/**
 * Per-account trash store under the app-internal `data/` tree (refused
 * by the file explorer), never inside the user's repo. The account id
 * is reduced to a safe path segment so it cannot escape the store.
 */
export function trashRootForUser(userId: string): string {
  const segment = userId.replace(/[^A-Za-z0-9_-]/g, '_');
  return path.join(WORKSPACE_ROOT, 'data', 'file-trash', segment || 'anonymous');
}
