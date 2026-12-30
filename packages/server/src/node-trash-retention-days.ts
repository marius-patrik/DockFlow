import { NODE_TRASH_DEFAULT_RETENTION_DAYS } from './node-trash';

/** Retention days from the environment, fail-closed to the default. */
export function nodeTrashRetentionDays(
  raw: string | undefined = process.env.DOCKFLOW_NODE_TRASH_RETENTION_DAYS,
): number {
  if (raw === undefined) return NODE_TRASH_DEFAULT_RETENTION_DAYS;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : NODE_TRASH_DEFAULT_RETENTION_DAYS;
}
