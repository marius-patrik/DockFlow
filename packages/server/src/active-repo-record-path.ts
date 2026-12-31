import path from 'node:path';
import { WORKSPACE_ROOT } from './workspace-path';

export function recordPath(userId: string, hostKey: string): string {
  // Better Auth user ids are opaque; keep only filesystem-safe chars.
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128);
  const host = hostKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  const name = host === 'local' ? `${safe}.json` : `${safe}--${host}.json`;
  return path.join(WORKSPACE_ROOT, 'data', 'active-repo', name);
}
