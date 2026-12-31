import { classifyIndexAudit } from './classify-index-audit';
import type { IndexAuditFacts, IndexAuditIndex, IndexAuditReport } from './index-audit-types';

/**
 * Live index audit (database.md §6): inventory every user index
 * from the catalogs joined with `pg_stat_user_indexes` scan counts,
 * the stats-reset age that decides whether idx_scan = 0 is
 * evidence, FK-leading support, extension availability
 * (pg_trgm/btree_gist/vector/ltree) and the GiST/BRIN/HNSW domain
 * signals (range/ltree/vector columns, append-table volume), then
 * classify. Read-only; the query function is injected so the
 * mapping is unit-testable and the CLI/smoke share one mechanism.
 */
export type IndexAuditQuery = (text: string) => Promise<{ rows: Array<Record<string, unknown>> }>;

const APPEND_TABLES = [
  'audit_events',
  'outbox_events',
  'doc_updates',
  'doc_versions',
  'chat_messages',
  'search_chunks',
  'file_versions',
  'jobs',
];

export async function collectIndexAudit(input: {
  query: IndexAuditQuery;
  minWindowSeconds?: number | undefined;
  brinMinBytes?: number | undefined;
}): Promise<IndexAuditReport> {
  const indexRows = await input.query(
    `select t.relname as table_name,
            i.relname as index_name,
            am.amname as method,
            ix.indisunique as is_unique,
            ix.indisprimary as is_primary,
            ix.indisvalid as is_valid,
            exists (
              select 1 from pg_constraint c where c.conindid = i.oid
            ) as constraint_backed,
            pg_get_expr(ix.indpred, ix.indrelid) as predicate,
            coalesce(s.idx_scan, 0) as idx_scan,
            pg_relation_size(i.oid) as size_bytes,
            (
              select array_agg(
                       pg_get_indexdef(i.oid, k.pos, true) || '|' ||
                       coalesce(opc.opcname, '') || '|' ||
                       case when (ix.indoption[k.pos - 1] & 1) = 1 then 'desc' else 'asc' end ||
                       case when (ix.indoption[k.pos - 1] & 2) = 2 then '|nullsfirst' else '' end
                       order by k.pos)
                from generate_series(1, ix.indnkeyatts) as k(pos)
                left join pg_opclass opc on opc.oid = ix.indclass[k.pos - 1]
            ) as keys,
            (
              select coalesce(array_agg(a.attname order by k.pos), '{}')
                from generate_series(ix.indnkeyatts + 1, ix.indnatts) as k(pos)
                join pg_attribute a
                  on a.attrelid = t.oid and a.attnum = ix.indkey[k.pos - 1]
            ) as include_columns
       from pg_index ix
       join pg_class i on i.oid = ix.indexrelid
       join pg_class t on t.oid = ix.indrelid
       join pg_namespace n on n.oid = t.relnamespace
       join pg_am am on am.oid = i.relam
       left join pg_stat_user_indexes s on s.indexrelid = i.oid
      where n.nspname not in ('pg_catalog', 'information_schema')`,
  );
  const fkRows = await input.query(
    `select t.relname as table_name, a.attname as column_name
       from pg_constraint c
       join pg_class t on t.oid = c.conrelid
       join pg_namespace n on n.oid = t.relnamespace
       join pg_attribute a on a.attrelid = t.oid and a.attnum = c.conkey[1]
      where c.contype = 'f'
        and n.nspname not in ('pg_catalog', 'information_schema')`,
  );
  const statsRows = await input.query(
    `select extract(epoch from now() - stats_reset) as age_seconds
       from pg_stat_database where datname = current_database()`,
  );
  const extensionRows = await input.query(
    `select a.name,
            (e.extname is not null) as installed
       from pg_available_extensions a
       left join pg_extension e on e.extname = a.name
      where a.name in ('pg_trgm', 'btree_gist', 'vector', 'ltree')`,
  );
  const domainRows = await input.query(
    `select count(*) filter (where udt_name = 'vector'
        or (table_name = 'search_chunks' and column_name = 'embedding'
          and udt_name = '_float4')) as vector_columns,
            count(*) filter (
              where udt_name in ('ltree', 'tstzrange', 'tsrange', 'daterange',
                                 'int4range', 'int8range', 'numrange')
            ) as range_or_ltree_columns
       from information_schema.columns
      where table_schema not in ('pg_catalog', 'information_schema')`,
  );
  const appendRows = await input.query(
    `select c.relname as table_name,
            greatest(c.reltuples, 0)::bigint as estimated_rows,
            pg_total_relation_size(c.oid) as total_bytes,
            exists (
              select 1 from pg_index ix
                join pg_class i on i.oid = ix.indexrelid
                join pg_am am on am.oid = i.relam and am.amname = 'brin'
               where ix.indrelid = c.oid
            ) as has_brin
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r'
        and n.nspname not in ('pg_catalog', 'information_schema')
        and c.relname in (${APPEND_TABLES.map((table) => `'${table}'`).join(', ')})`,
  );

  const num = (value: unknown): number => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const indexes: IndexAuditIndex[] = indexRows.rows.map((row) => ({
    name: String(row.index_name),
    table: String(row.table_name),
    method: String(row.method),
    unique: row.is_unique === true,
    primary: row.is_primary === true,
    constraintBacked: row.constraint_backed === true,
    valid: row.is_valid === true,
    keys: Array.isArray(row.keys) ? row.keys.map(String) : [],
    includeColumns: Array.isArray(row.include_columns) ? row.include_columns.map(String) : [],
    predicate: typeof row.predicate === 'string' ? row.predicate : null,
    idxScan: num(row.idx_scan),
    sizeBytes: num(row.size_bytes),
    soleFkSupport: false,
  }));
  // Sole FK support: the only index whose first key is the FK's
  // first column (plain column key, before the |opclass suffix).
  const firstKeyColumn = (index: IndexAuditIndex): string =>
    (index.keys[0] ?? '').split('|')[0]?.replace(/^"|"$/g, '') ?? '';
  for (const fk of fkRows.rows) {
    const table = String(fk.table_name);
    const column = String(fk.column_name);
    const leading = indexes.filter(
      (index) => index.table === table && firstKeyColumn(index) === column,
    );
    if (leading.length === 1 && leading[0]) leading[0].soleFkSupport = true;
  }

  const ageRaw = statsRows.rows[0]?.age_seconds;
  const facts: IndexAuditFacts = {
    indexes,
    statsResetAgeSeconds: ageRaw === null || ageRaw === undefined ? null : num(ageRaw),
    extensions: ['pg_trgm', 'btree_gist', 'vector', 'ltree'].map((name) => {
      const row = extensionRows.rows.find((entry) => entry.name === name);
      return { name, installed: row?.installed === true, available: row !== undefined };
    }),
    vectorColumns: num(domainRows.rows[0]?.vector_columns),
    rangeOrLtreeColumns: num(domainRows.rows[0]?.range_or_ltree_columns),
    appendTables: appendRows.rows.map((row) => ({
      table: String(row.table_name),
      estimatedRows: num(row.estimated_rows),
      totalBytes: num(row.total_bytes),
      hasBrinIndex: row.has_brin === true,
    })),
    minWindowSeconds: input.minWindowSeconds,
    brinMinBytes: input.brinMinBytes,
  };
  return classifyIndexAudit(facts);
}
