import { DEFAULT_TRASH_RETENTION_DAYS } from '@dockflow/client/lib/trash-retention/resolve-trash-retention-days';

/** Trash retention: entries older than the account's retention are purged. */
export function isTrashExpired(
  deletedAt: string,
  now: number,
  retentionDays: number = DEFAULT_TRASH_RETENTION_DAYS,
): boolean {
  const deleted = new Date(deletedAt).getTime();
  return Number.isNaN(deleted) || now - deleted > retentionDays * 24 * 60 * 60 * 1000;
}
