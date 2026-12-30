import { findRedundantIndexes } from './find-redundant-indexes';
import { findUnusedIndexes } from './find-unused-indexes';
import type { IndexAuditFacts, IndexAuditReport } from './index-audit-types';
import { indexExtensionReadiness } from './index-extension-readiness';

/**
 * Index audit verdicts (database.md §6), pure over collected
 * facts: provably redundant indexes, unused indexes gated on a
 * representative stats window (default 30 days), and
 * pg_trgm/GiST/BRIN/HNSW readiness failing closed with the
 * missing domain/extension named.
 */
export function classifyIndexAudit(facts: IndexAuditFacts): IndexAuditReport {
  const minWindowSeconds = facts.minWindowSeconds ?? 30 * 24 * 3600;
  const brinMinBytes = facts.brinMinBytes ?? 1024 * 1024 * 1024;
  const redundant = findRedundantIndexes(facts.indexes);
  const unused = findUnusedIndexes({
    indexes: facts.indexes,
    redundantNames: new Set(redundant.map((verdict) => verdict.name)),
    statsResetAgeSeconds: facts.statsResetAgeSeconds,
    minWindowSeconds,
  });
  const reclaimableBytes =
    redundant.reduce((sum, verdict) => sum + verdict.sizeBytes, 0) +
    unused
      .filter((verdict) => verdict.status === 'drop-candidate')
      .reduce((sum, verdict) => sum + verdict.sizeBytes, 0);
  return {
    indexCount: facts.indexes.length,
    totalIndexBytes: facts.indexes.reduce((sum, index) => sum + index.sizeBytes, 0),
    redundant,
    unused,
    reclaimableBytes,
    statsResetAgeSeconds: facts.statsResetAgeSeconds,
    minWindowSeconds,
    extensions: indexExtensionReadiness(facts, brinMinBytes),
  };
}
