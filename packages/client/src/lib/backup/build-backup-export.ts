import { APP_VERSION } from '@/lib/help/app-version';
import { isSecretBackupKey } from './is-secret-backup-key';

export interface BackupExport {
  app: 'dockflow';
  kind: 'local-backup';
  version: string;
  exportedAt: string;
  /** Local Dockflow entries included, JSON values parsed where possible. */
  entries: Record<string, unknown>;
  /** Secret-looking Dockflow keys left out, counted so the gap is visible. */
  excludedSecretKeys: number;
  /** Server workspace data (§12), when the signed-in export ran. */
  server?: unknown;
}

/**
 * One-click backup (§12): every Dockflow local entry — settings,
 * layout, profiles, panel state — plus the account's server
 * workspace section when signed in, in one JSON file the user owns.
 * Secret-looking keys never enter the export; they are counted in the
 * manifest so the omission is explicit, not silent. The keychain
 * travels only as encrypted envelopes inside the server section.
 */
export function buildBackupExport(
  storage: Iterable<readonly [string, string]>,
  now: Date = new Date(),
  server?: unknown,
): BackupExport {
  const entries: Record<string, unknown> = {};
  let excludedSecretKeys = 0;
  for (const [key, value] of storage) {
    if (!key.toLowerCase().includes('dockflow')) continue;
    if (isSecretBackupKey(key)) {
      excludedSecretKeys += 1;
      continue;
    }
    try {
      entries[key] = JSON.parse(value) as unknown;
    } catch {
      entries[key] = value;
    }
  }
  return {
    app: 'dockflow',
    kind: 'local-backup',
    version: APP_VERSION,
    exportedAt: now.toISOString(),
    entries,
    excludedSecretKeys,
    ...(server !== undefined ? { server } : {}),
  };
}
