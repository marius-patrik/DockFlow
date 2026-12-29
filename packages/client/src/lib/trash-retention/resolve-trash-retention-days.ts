/** Default days a deleted file stays recoverable in the account trash. */
export const DEFAULT_TRASH_RETENTION_DAYS = 30;

/**
 * Resolve the `general.trashRetentionDays` setting to a usable day
 * count: whole days clamped to 1..365, anything else the default.
 */
export function resolveTrashRetentionDays(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_TRASH_RETENTION_DAYS;
  }
  return Math.min(365, Math.max(1, Math.round(value)));
}
