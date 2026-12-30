import type { ExtensionReadinessVerdict, IndexAuditFacts } from './index-audit-types';

/**
 * Extension-mechanism readiness (database.md §6): pg_trgm, GiST,
 * BRIN and HNSW each report in-use / ready / candidate /
 * no-domain / blocked with the exact missing piece named
 * (extension unavailable, no embedding column, no range/ltree
 * column, append tables under the BRIN size floor) — never a
 * silent skip.
 */
export function indexExtensionReadiness(
  facts: IndexAuditFacts,
  brinMinBytes: number,
): ExtensionReadinessVerdict[] {
  const extensionVerdict = (
    mechanism: string,
    name: string,
    inUse: boolean,
    domainReason: string | null,
  ): ExtensionReadinessVerdict => {
    if (inUse) return { mechanism, status: 'in-use', reason: `${name} index present` };
    if (domainReason) return { mechanism, status: 'no-domain', reason: domainReason };
    const entry = facts.extensions.find((candidate) => candidate.name === name);
    if (entry?.installed) {
      return { mechanism, status: 'ready', reason: `${name} installed, domain present` };
    }
    if (entry?.available) {
      return {
        mechanism,
        status: 'ready',
        reason: `${name} available to CREATE EXTENSION, domain present`,
      };
    }
    return {
      mechanism,
      status: 'blocked',
      reason: `${name} extension not available on this Postgres — mechanism fails closed`,
    };
  };
  const hasMethod = (method: string) => facts.indexes.some((index) => index.method === method);
  const hasTrgm = facts.indexes.some((index) =>
    index.keys.some((key) => key.includes('gin_trgm_ops')),
  );
  const brinCandidates = facts.appendTables.filter(
    (table) => table.totalBytes >= brinMinBytes && !table.hasBrinIndex,
  );
  return [
    extensionVerdict('pg_trgm', 'pg_trgm', hasTrgm, null),
    facts.rangeOrLtreeColumns > 0 || hasMethod('gist')
      ? extensionVerdict('gist', 'btree_gist', hasMethod('gist'), null)
      : {
          mechanism: 'gist',
          status: 'no-domain',
          reason:
            'no range/ltree column in the schema; GiST (core) + btree_gist EXCLUDE ' +
            'arrive with the first range/booking domain (db-audit refuses one without it)',
        },
    hasMethod('brin')
      ? { mechanism: 'brin', status: 'in-use', reason: 'BRIN index present' }
      : brinCandidates.length > 0
        ? {
            mechanism: 'brin',
            status: 'candidate',
            reason:
              `append tables over ${brinMinBytes} bytes without BRIN: ` +
              brinCandidates.map((table) => table.table).join(', '),
          }
        : {
            mechanism: 'brin',
            status: 'no-domain',
            reason:
              `no append table over ${brinMinBytes} bytes yet (BRIN is core Postgres, ` +
              'no extension needed when volume arrives)',
          },
    extensionVerdict(
      'hnsw',
      'vector',
      hasMethod('hnsw'),
      facts.vectorColumns === 0
        ? 'no embedding vector column in the schema — HNSW arrives with the pgvector pick (§8)'
        : null,
    ),
  ];
}
