/** Trash retention: entries older than this are purged on list/delete. */
export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function isTrashExpired(deletedAt: string, now: number): boolean {
  const deleted = new Date(deletedAt).getTime();
  return Number.isNaN(deleted) || now - deleted > TRASH_RETENTION_MS;
}
