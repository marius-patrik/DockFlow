import { APP_VERSION } from '@/lib/help/app-version';
import { isCurrentAccountBackupKey } from './is-current-account-backup-key';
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
 * One-click backup (§12): the current account's Dockflow local
 * entries — settings, layout, profiles, panel state — plus the
 * device-level remote-server registry and, when signed in, the
 * account's server workspace section, in one JSON file the user
 * owns. The current-account filter (`isCurrentAccountBackupKey`) is
 * enforced here, at the builder, so export and restore accept
 * exactly the same keys: another account's scoped mirrors and stale
 * unscoped legacy keys (e.g. pre-scoping `dockflow-settings`) never
 * enter the file, whoever gathered the pairs. Secret-looking keys
 * never enter the export either; they are counted in the manifest
 * so the omission is explicit, not silent. The keychain travels
 * only as encrypted envelopes inside the server section.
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
    if (!isCurrentAccountBackupKey(key)) continue;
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
