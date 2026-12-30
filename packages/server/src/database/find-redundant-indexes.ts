import type { IndexAuditIndex, RedundantIndexVerdict } from './index-audit-types';

/**
 * Provably redundant indexes (database.md §6): a non-unique btree
 * whose keys are a prefix of (or equal to) another valid btree on
 * the same table with an equal-or-absent predicate, whose INCLUDE
 * payload the covering index also carries. Unique, primary and
 * constraint-backed indexes are never redundant — they enforce,
 * not just search. Equal-key twins keep the unique one, else the
 * lexicographically first name, so exactly one drops.
 */
export function findRedundantIndexes(indexes: readonly IndexAuditIndex[]): RedundantIndexVerdict[] {
  const normalizePredicate = (predicate: string | null): string =>
    (predicate ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const covers = (cover: IndexAuditIndex, index: IndexAuditIndex): boolean => {
    if (cover.name === index.name || cover.table !== index.table) return false;
    if (cover.method !== 'btree' || !cover.valid) return false;
    const coverPredicate = normalizePredicate(cover.predicate);
    if (coverPredicate !== '' && coverPredicate !== normalizePredicate(index.predicate)) {
      return false;
    }
    if (cover.keys.length < index.keys.length) return false;
    if (!index.keys.every((key, position) => cover.keys[position] === key)) return false;
    const payload = new Set([...cover.keys, ...cover.includeColumns]);
    if (!index.includeColumns.every((column) => payload.has(column))) return false;
    if (cover.keys.length > index.keys.length) return true;
    if (cover.unique || cover.constraintBacked || cover.primary) return true;
    return cover.name < index.name;
  };

  const redundant: RedundantIndexVerdict[] = [];
  for (const index of indexes) {
    if (index.method !== 'btree' || index.unique || index.primary || index.constraintBacked) {
      continue;
    }
    if (!index.valid || index.keys.length === 0) continue;
    const cover = indexes
      .filter((candidate) => covers(candidate, index))
      .sort((a, b) => a.keys.length - b.keys.length || a.name.localeCompare(b.name))[0];
    if (cover) {
      redundant.push({
        name: index.name,
        table: index.table,
        coveredBy: cover.name,
        kind: cover.keys.length === index.keys.length ? 'exact-duplicate' : 'prefix',
        sizeBytes: index.sizeBytes,
      });
    }
  }
  return redundant.sort((a, b) => a.name.localeCompare(b.name));
}
