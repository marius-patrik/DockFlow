import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isCurrentAccountBackupKey } from './is-current-account-backup-key';
import { isSecretBackupKey } from './is-secret-backup-key';

export type BackupRestoreVerification =
  | {
      ok: true;
      exportedAt: string;
      version: string;
      /** Verified entries ready to write back, values serialised. */
      entries: [string, string][];
      /** Secret-looking keys in the file, refused and counted. */
      skippedSecretKeys: number;
      /** Non-Dockflow keys in the file, refused and counted. */
      skippedForeignKeys: number;
      /** Server workspace section, when the backup carries one. */
      server: Record<string, unknown> | null;
    }
  | { ok: false; reason: 'not-json' | 'not-dockflow-backup' | 'no-entries' };

/**
 * Restore verification (§12): a backup file is checked before anything
 * is written — it must be a Dockflow local-backup manifest with entries,
 * and even a hand-crafted file cannot restore secret-looking, foreign
 * or another account's scoped keys; those are refused and counted so
 * the report is explicit. Accepted keys are exactly what an export
 * carries: the current account's scoped entries plus the device-level
 * remote-server registry (`isCurrentAccountBackupKey`).
 */
export function verifyBackupRestore(text: string): BackupRestoreVerification {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    ignoreCaughtError(
      'parse backup file',
      error,
      'a non-JSON file is reported to the caller as not-json',
    );
    return { ok: false, reason: 'not-json' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, reason: 'not-dockflow-backup' };
  }
  const manifest = parsed as Record<string, unknown>;
  if (
    manifest.app !== 'dockflow' ||
    manifest.kind !== 'local-backup' ||
    typeof manifest.entries !== 'object' ||
    manifest.entries === null ||
    Array.isArray(manifest.entries)
  ) {
    return { ok: false, reason: 'not-dockflow-backup' };
  }
  const entries: [string, string][] = [];
  let skippedSecretKeys = 0;
  let skippedForeignKeys = 0;
  for (const [key, value] of Object.entries(manifest.entries)) {
    if (!key.toLowerCase().includes('dockflow')) {
      skippedForeignKeys += 1;
      continue;
    }
    if (isSecretBackupKey(key)) {
      skippedSecretKeys += 1;
      continue;
    }
    if (!isCurrentAccountBackupKey(key)) {
      skippedForeignKeys += 1;
      continue;
    }
    entries.push([key, typeof value === 'string' ? value : JSON.stringify(value)]);
  }
  const server =
    typeof manifest.server === 'object' &&
    manifest.server !== null &&
    !Array.isArray(manifest.server)
      ? (manifest.server as Record<string, unknown>)
      : null;
  if (entries.length === 0 && !server) return { ok: false, reason: 'no-entries' };
  return {
    ok: true,
    exportedAt: typeof manifest.exportedAt === 'string' ? manifest.exportedAt : '',
    version: typeof manifest.version === 'string' ? manifest.version : '',
    entries,
    skippedSecretKeys,
    skippedForeignKeys,
    server,
  };
}
