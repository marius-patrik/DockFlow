import { buildBackupExport } from './build-backup-export';
import { isCurrentAccountBackupKey } from './is-current-account-backup-key';

/**
 * Download the backup export as one dated JSON file: the current
 * account's local entries (row 39) plus, when signed in, the server
 * workspace section (§12).
 */
export function downloadBackupExport(server?: unknown): number {
  const pairs: [string, string][] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key && isCurrentAccountBackupKey(key)) pairs.push([key, localStorage.getItem(key) ?? '']);
  }
  const backup = buildBackupExport(pairs, new Date(), server);
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `dockflow-backup-${backup.exportedAt.slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  return Object.keys(backup.entries).length;
}
