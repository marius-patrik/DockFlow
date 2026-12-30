import type { IndexAuditIndex, UnusedIndexVerdict } from './index-audit-types';

/**
 * Unused indexes (database.md §6): idx_scan 0, but only a drop
 * candidate after a representative stats window since the counters
 * were reset; a shorter or unknown window is `watch` with the
 * reason named — fail-closed, because a fresh install's counters
 * say nothing. Sole FK-support indexes are exempt: parent deletes
 * need them even when no query scans them. Redundant indexes are
 * already reported by findRedundantIndexes and skip here.
 */
export function findUnusedIndexes(input: {
  indexes: readonly IndexAuditIndex[];
  redundantNames: ReadonlySet<string>;
  statsResetAgeSeconds: number | null;
  minWindowSeconds: number;
}): UnusedIndexVerdict[] {
  const age = input.statsResetAgeSeconds;
  const windowReady = age !== null && age >= input.minWindowSeconds;
  const unused: UnusedIndexVerdict[] = [];
  for (const index of input.indexes) {
    if (index.idxScan > 0 || index.unique || index.primary || index.constraintBacked) continue;
    if (input.redundantNames.has(index.name) || index.soleFkSupport || !index.valid) continue;
    unused.push({
      name: index.name,
      table: index.table,
      sizeBytes: index.sizeBytes,
      status: windowReady ? 'drop-candidate' : 'watch',
      reason: windowReady
        ? `idx_scan = 0 over ${Math.floor((age ?? 0) / 86400)}d of stats ` +
          `(window ${Math.floor(input.minWindowSeconds / 86400)}d)`
        : age === null
          ? 'stats reset time unknown — representative window unproven, keeping'
          : `stats window ${Math.floor(age / 86400)}d < ` +
            `${Math.floor(input.minWindowSeconds / 86400)}d representative window, keeping`,
    });
  }
  return unused.sort((a, b) => b.sizeBytes - a.sizeBytes);
}
