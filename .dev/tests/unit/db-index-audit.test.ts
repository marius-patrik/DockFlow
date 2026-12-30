import { describe, expect, test } from 'bun:test';
import { classifyIndexAudit } from '../../../packages/server/src/database/classify-index-audit';
import { collectIndexAudit } from '../../../packages/server/src/database/collect-index-audit';
import type {
  IndexAuditFacts,
  IndexAuditIndex,
} from '../../../packages/server/src/database/index-audit-types';

/**
 * DB indexing audit (database.md §6): redundant (exact-duplicate /
 * prefix) detection, unused-drop candidacy gated on a
 * representative pg_stat window, sole-FK-support exemption, and
 * pg_trgm/GiST/BRIN/HNSW readiness failing closed with the missing
 * domain/extension named.
 */

function index(overrides: Partial<IndexAuditIndex>): IndexAuditIndex {
  return {
    name: 't_idx',
    table: 't',
    method: 'btree',
    unique: false,
    primary: false,
    constraintBacked: false,
    valid: true,
    keys: ['user_id|text_ops|asc'],
    includeColumns: [],
    predicate: null,
    idxScan: 10,
    sizeBytes: 8192,
    soleFkSupport: false,
    ...overrides,
  };
}

function facts(overrides: Partial<IndexAuditFacts>): IndexAuditFacts {
  return {
    indexes: [],
    statsResetAgeSeconds: 90 * 86400,
    extensions: [
      { name: 'pg_trgm', installed: true, available: true },
      { name: 'btree_gist', installed: false, available: true },
      { name: 'vector', installed: false, available: false },
      { name: 'ltree', installed: false, available: true },
    ],
    vectorColumns: 0,
    rangeOrLtreeColumns: 0,
    appendTables: [
      { table: 'audit_events', estimatedRows: 100, totalBytes: 4096, hasBrinIndex: false },
    ],
    ...overrides,
  };
}

describe('redundant index detection (§6)', () => {
  test('prefix of a longer btree is redundant, covered by the shortest cover', () => {
    const report = classifyIndexAudit(
      facts({
        indexes: [
          index({ name: 't_user_idx' }),
          index({
            name: 't_user_file_idx',
            unique: true,
            keys: ['user_id|text_ops|asc', 'file_key|text_ops|asc'],
          }),
          index({
            name: 't_user_type_idx',
            keys: ['user_id|text_ops|asc', 'type|text_ops|asc'],
          }),
        ],
      }),
    );
    expect(report.redundant).toEqual([
      {
        name: 't_user_idx',
        table: 't',
        coveredBy: 't_user_file_idx',
        kind: 'prefix',
        sizeBytes: 8192,
      },
    ]);
  });

  test('exact twins flag one, unique/constraint/partial/desc twins keep both', () => {
    const report = classifyIndexAudit(
      facts({
        indexes: [
          index({ name: 'a_idx' }),
          index({ name: 'b_idx' }),
          index({ name: 'c_idx', unique: true, table: 'u' }),
          index({ name: 'd_idx', table: 'u' }),
          index({ name: 'e_idx', table: 'v', predicate: 'deleted_at IS NULL' }),
          index({
            name: 'f_idx',
            table: 'v',
            keys: ['user_id|text_ops|asc', 'id|uuid_ops|asc'],
            predicate: 'deleted_at IS NULL',
          }),
          index({ name: 'g_idx', table: 'w', keys: ['user_id|text_ops|desc'] }),
          index({
            name: 'h_idx',
            table: 'w',
            keys: ['user_id|text_ops|asc', 'id|uuid_ops|asc'],
          }),
        ],
      }),
    );
    expect(
      report.redundant.map((verdict) => [verdict.name, verdict.coveredBy, verdict.kind]),
    ).toEqual([
      ['b_idx', 'a_idx', 'exact-duplicate'],
      ['d_idx', 'c_idx', 'exact-duplicate'],
      ['e_idx', 'f_idx', 'prefix'],
    ]);
  });

  test('INCLUDE payload must be carried by the cover; gin is never prefix-flagged', () => {
    const report = classifyIndexAudit(
      facts({
        indexes: [
          index({ name: 'p_idx', table: 'p', includeColumns: ['title'] }),
          index({
            name: 'p_long_idx',
            table: 'p',
            keys: ['user_id|text_ops|asc', 'id|uuid_ops|asc'],
          }),
          index({
            name: 'q_gin_idx',
            table: 'q',
            method: 'gin',
            keys: ['tags|jsonb_path_ops|asc'],
          }),
          index({
            name: 'q_gin_long_idx',
            table: 'q',
            method: 'gin',
            keys: ['tags|jsonb_path_ops|asc', 'urls|jsonb_path_ops|asc'],
          }),
        ],
      }),
    );
    expect(report.redundant).toEqual([]);
  });
});

describe('unused index window (§6)', () => {
  const unusedIndex = index({ name: 'cold_idx', table: 'cold', idxScan: 0, sizeBytes: 16384 });

  test('idx_scan 0 past the representative window is a drop candidate', () => {
    const report = classifyIndexAudit(facts({ indexes: [unusedIndex] }));
    expect(report.unused).toHaveLength(1);
    expect(report.unused[0]?.status).toBe('drop-candidate');
    expect(report.reclaimableBytes).toBe(16384);
  });

  test('short or unknown stats window watches and reclaims nothing', () => {
    for (const age of [2 * 86400, null]) {
      const report = classifyIndexAudit(
        facts({ indexes: [unusedIndex], statsResetAgeSeconds: age }),
      );
      expect(report.unused[0]?.status).toBe('watch');
      expect(report.unused[0]?.reason).toContain('keeping');
      expect(report.reclaimableBytes).toBe(0);
    }
  });

  test('sole FK support, unique and scanned indexes are exempt', () => {
    const report = classifyIndexAudit(
      facts({
        indexes: [
          index({ name: 'fk_idx', table: 'a', idxScan: 0, soleFkSupport: true }),
          index({ name: 'uq_idx', table: 'b', idxScan: 0, unique: true }),
          index({ name: 'hot_idx', table: 'c', idxScan: 5 }),
        ],
      }),
    );
    expect(report.unused).toEqual([]);
  });
});

describe('extension readiness (§6)', () => {
  test('trgm in use; gist/brin/hnsw name their missing domain', () => {
    const report = classifyIndexAudit(
      facts({
        indexes: [
          index({
            name: 'search_chunks_title_trgm_gin_idx',
            table: 'search_chunks',
            method: 'gin',
            keys: ['title|gin_trgm_ops|asc'],
          }),
        ],
      }),
    );
    const byMechanism = new Map(report.extensions.map((entry) => [entry.mechanism, entry]));
    expect(byMechanism.get('pg_trgm')?.status).toBe('in-use');
    expect(byMechanism.get('gist')?.status).toBe('no-domain');
    expect(byMechanism.get('gist')?.reason).toContain('no range/ltree column');
    expect(byMechanism.get('brin')?.status).toBe('no-domain');
    expect(byMechanism.get('hnsw')?.status).toBe('no-domain');
    expect(byMechanism.get('hnsw')?.reason).toContain('no embedding vector column');
  });

  test('vector domain without the extension blocks closed; big append table names BRIN', () => {
    const report = classifyIndexAudit(
      facts({
        vectorColumns: 1,
        appendTables: [
          {
            table: 'audit_events',
            estimatedRows: 50_000_000,
            totalBytes: 2 * 1024 * 1024 * 1024,
            hasBrinIndex: false,
          },
        ],
      }),
    );
    const byMechanism = new Map(report.extensions.map((entry) => [entry.mechanism, entry]));
    expect(byMechanism.get('hnsw')?.status).toBe('blocked');
    expect(byMechanism.get('hnsw')?.reason).toContain('vector extension not available');
    expect(byMechanism.get('brin')?.status).toBe('candidate');
    expect(byMechanism.get('brin')?.reason).toContain('audit_events');
  });
});

describe('collectIndexAudit mapping (§6)', () => {
  test('catalog rows map to verdicts with sole-FK detection', async () => {
    // Catalog rows carry Postgres snake_case column names, exactly
    // as pg returns them; build them from entries so the fixture
    // keys stay data, not identifiers.
    const catalogRow = (entries: Array<[string, unknown]>): Record<string, unknown> =>
      Object.fromEntries(entries);
    const indexRow = (
      name: string,
      unique: boolean,
      idxScan: string,
      keys: string[],
    ): Record<string, unknown> =>
      catalogRow([
        ['table_name', 'docs'],
        ['index_name', name],
        ['method', 'btree'],
        ['is_unique', unique],
        ['is_primary', false],
        ['is_valid', true],
        ['constraint_backed', false],
        ['predicate', null],
        ['idx_scan', idxScan],
        ['size_bytes', '8192'],
        ['keys', keys],
        ['include_columns', []],
      ]);
    const rowsByNeedle: Array<[string, Array<Record<string, unknown>>]> = [
      [
        'pg_stat_user_indexes',
        [
          indexRow('docs_user_idx', false, '0', ['user_id|text_ops|asc']),
          indexRow('docs_user_file_idx', true, '42', [
            'user_id|text_ops|asc',
            'file_key|text_ops|asc',
          ]),
          indexRow('docs_node_idx', false, '0', ['node_id|uuid_ops|asc']),
        ],
      ],
      [
        'pg_constraint',
        [
          catalogRow([
            ['table_name', 'docs'],
            ['column_name', 'node_id'],
          ]),
        ],
      ],
      ['pg_stat_database', [catalogRow([['age_seconds', String(90 * 86400)]])]],
      ['pg_available_extensions', [{ name: 'pg_trgm', installed: true }]],
      [
        'information_schema',
        [
          catalogRow([
            ['vector_columns', '0'],
            ['range_or_ltree_columns', '0'],
          ]),
        ],
      ],
      ['pg_total_relation_size', []],
    ];
    const report = await collectIndexAudit({
      query: async (text) => ({
        rows: rowsByNeedle.find(([needle]) => text.includes(needle))?.[1] ?? [],
      }),
    });
    expect(report.indexCount).toBe(3);
    expect(report.redundant.map((verdict) => verdict.name)).toEqual(['docs_user_idx']);
    // docs_node_idx is sole FK support: exempt from unused despite idx_scan 0.
    expect(report.unused).toEqual([]);
    expect(report.extensions.find((entry) => entry.mechanism === 'pg_trgm')?.status).toBe('ready');
  });
});
