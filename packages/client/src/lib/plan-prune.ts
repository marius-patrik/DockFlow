import type { PrunePlan, StorageEntry } from './video-more';

/** Oldest cache first until total usage fits the budget. Outputs untouched. */
export function planPrune(entries: StorageEntry[], budgetBytes: number): PrunePlan {
  const total = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
  const cacheOldest = entries
    .filter((entry) => entry.kind === 'cache')
    .sort((a, b) => a.modifiedMs - b.modifiedMs);
  const toDelete: StorageEntry[] = [];
  let remaining = total;
  for (const entry of cacheOldest) {
    if (remaining <= budgetBytes) break;
    toDelete.push(entry);
    remaining -= entry.sizeBytes;
  }
  return {
    delete: toDelete,
    freedBytes: total - remaining,
    remainingBytes: remaining,
  };
}
