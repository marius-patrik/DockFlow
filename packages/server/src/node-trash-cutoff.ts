/** Retention cutoff: rows trashed strictly before this are purgeable. */
export function nodeTrashCutoff(now: Date, retentionDays: number): Date {
  if (!Number.isSafeInteger(retentionDays) || retentionDays <= 0) {
    throw new Error('node-trash: retentionDays must be a positive integer');
  }
  return new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
}
