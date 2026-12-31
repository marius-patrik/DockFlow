/**
 * Writer inventory + shard-readiness audit (database.md §19).
 * Every server write site is inventoried and classified by its
 * target table's shard key: workspace-scoped (shard-ready), legacy
 * (in the LEGACY_NON_WORKSPACE_TABLES ratchet, named), or exempt
 * (auth tables, GLOBAL_TABLES, `workspaces` itself). The audit is
 * fail-closed: a write whose target cannot be resolved to a schema
 * table — unknown identifier, unknown raw-SQL table, unexpanded
 * dynamic table — is an error naming the file and target, never a
 * silent skip. Joins onto non-scoped tables and transactions
 * spanning multiple tables are named as the cross-shard surface a
 * future shard-by-workspace split must route explicitly.
 * `shardReadiness.missing` names every blocker (legacy tables
 * without `workspace_id`, absent composite FKs, unresolved
 * writers); `ready` is true only when that list is empty.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEGACY_NON_WORKSPACE_TABLES, NON_WORKSPACE_EXEMPT_TABLES } from './db-audit';

export interface DbSource {
  file: string;
  src: string;
}

export type WriterClass = 'scoped' | 'legacy' | 'exempt';

export interface DbWriterAuditResult {
  writerCount: number;
  writersByClass: Record<WriterClass, number>;
  /** Distinct legacy tables that still have writers, sorted. */
  legacyWriterTables: string[];
  /** Dynamic-table write sites expanded through a table map (same-file or imported). */
  dynamicWriters: string[];
  joinCount: number;
  /** Joins onto legacy/exempt tables: the named cross-shard surface. */
  crossShardJoins: string[];
  /** Files whose transaction writes ≥2 distinct tables, named. */
  crossTableTransactions: string[];
  shardReadiness: { ready: boolean; missing: string[] };
  errors: string[];
}

interface TableInfo {
  table: string;
  cls: WriterClass | 'unscoped';
}

function parseSchemaTables(sources: readonly DbSource[]): Map<string, TableInfo> {
  const byExport = new Map<string, TableInfo>();
  for (const { file, src } of sources) {
    const blocks = src.split(
      /(?=export const \w+ = (?:pgTable|(?:app|auth|system)Schema\s*\.\s*table)\()/,
    );
    for (const block of blocks) {
      const head = block.match(
        /export const (\w+) = (?:pgTable|(?:app|auth|system)Schema\s*\.\s*table)\(\s*'([^']+)'/,
      );
      if (!head) continue;
      const [, exportName, table] = head as unknown as [string, string, string];
      const scoped =
        /(?:parent)?[Ww]orkspaceIdColumn\(/.test(block) ||
        /\b(?:text|uuid)\('workspace_id'\)/.test(block);
      const cls: TableInfo['cls'] = scoped
        ? 'scoped'
        : file === 'auth-schema.ts' || NON_WORKSPACE_EXEMPT_TABLES.includes(table)
          ? 'exempt'
          : LEGACY_NON_WORKSPACE_TABLES.includes(table)
            ? 'legacy'
            : 'unscoped';
      byExport.set(exportName, { table, cls });
    }
  }
  return byExport;
}

/** Table maps defined anywhere in the audited sources:
 * `const MAP = { kind: concreteTable, ... }` where every value is a
 * schema table. A name defined with conflicting tables is dropped
 * (fail closed: the writer stays unresolved). */
function parseTableMaps(
  sources: readonly DbSource[],
  byExport: Map<string, TableInfo>,
): Map<string, string[]> {
  const maps = new Map<string, string[]>();
  const conflicts = new Set<string>();
  for (const { src } of sources) {
    for (const m of src.matchAll(/(?:export\s+)?const (\w+) = \{([^}]*)\}/g)) {
      const name = m[1] as string;
      const entries = [...(m[2] ?? '').matchAll(/(\w+)\s*:\s*(\w+)/g)];
      if (entries.length === 0) continue;
      const tables = entries.map((e) => e[2] as string);
      if (!tables.every((t) => byExport.has(t))) continue;
      const existing = maps.get(name);
      if (existing && existing.join(',') !== tables.join(',')) conflicts.add(name);
      else maps.set(name, tables);
    }
  }
  for (const name of conflicts) maps.delete(name);
  return maps;
}

/** Dynamic-table expansion: `const table = MAP[...]` (map defined in
 * the same file or imported from another audited source) or a
 * ternary between concrete tables (`kind === 'doc' ? docVersions :
 * fileVersions`) expands to every concrete table it can name. */
function dynamicMapTables(
  src: string,
  ident: string,
  byExport: Map<string, TableInfo>,
  tableMaps: Map<string, string[]>,
): string[] | null {
  const ternary = src.match(new RegExp(`const ${ident} = [^;?]*\\?\\s*(\\w+)\\s*:\\s*(\\w+)\\s*;`));
  if (ternary) {
    const tables = [ternary[1], ternary[2]].filter(
      (name): name is string => name !== undefined && byExport.has(name),
    );
    return tables.length === 2 ? tables : null;
  }
  const assign = src.match(new RegExp(`const ${ident} = (\\w+)\\[`));
  if (!assign) return null;
  const imported = tableMaps.get(assign[1] as string);
  if (imported) return imported;
  const map = src.match(new RegExp(`const ${assign[1]} = \\{([^}]*)\\}`));
  if (!map) return null;
  const tables = [...(map[1] ?? '').matchAll(/:\s*(\w+)/g)]
    .map((m) => m[1])
    .filter((name): name is string => name !== undefined && byExport.has(name));
  return tables.length > 0 ? tables : null;
}

interface AuditState {
  byExport: Map<string, TableInfo>;
  tableMaps: Map<string, string[]>;
  byTable: Map<string, TableInfo>;
  errors: string[];
  writersByClass: Record<WriterClass, number>;
  legacyWriterTables: Set<string>;
  dynamicWriters: string[];
  crossShardJoins: string[];
  crossTableTransactions: string[];
  writerCount: number;
  joinCount: number;
}

function recordWriter(state: AuditState, file: string, info: TableInfo): void {
  state.writerCount++;
  if (info.cls === 'unscoped') {
    state.errors.push(
      `${file}: writer targets ${info.table} with no workspace_id and no ratchet/exempt ` +
        `classification — shard key missing (database.md §19)`,
    );
    return;
  }
  state.writersByClass[info.cls]++;
  if (info.cls === 'legacy') state.legacyWriterTables.add(info.table);
}

function scanDrizzleWriters(state: AuditState, file: string, src: string): void {
  const isBatchedInsertDef = file.endsWith('db/batched-insert.ts');
  for (const m of src.matchAll(/\b(\w+)\s*\.\s*(?:insert|update|delete)\s*\(\s*([A-Za-z_]\w*)/g)) {
    const receiver = m[1] as string;
    const ident = m[2] as string;
    // A write site is a db/tx receiver, or any receiver targeting a
    // schema table; Map/Set .delete(key) etc. are not writers.
    if (receiver !== 'db' && receiver !== 'tx' && !state.byExport.has(ident)) continue;
    const info = state.byExport.get(ident);
    if (info) {
      recordWriter(state, file, info);
    } else if (isBatchedInsertDef && ident === 'table') {
      state.dynamicWriters.push(`${file}: batchedInsert definition (callers inventoried)`);
    } else {
      const expanded = dynamicMapTables(src, ident, state.byExport, state.tableMaps);
      if (expanded) {
        state.dynamicWriters.push(
          `${file}: dynamic ${ident} expands to ${expanded
            .map((name) => state.byExport.get(name)?.table)
            .join(', ')}`,
        );
        for (const name of expanded) {
          recordWriter(state, file, state.byExport.get(name) as TableInfo);
        }
      } else {
        state.errors.push(
          `${file}: unresolved writer target '${ident}' — name the table or expand the ` +
            `dynamic map so the shard key is auditable (database.md §19)`,
        );
      }
    }
  }
  for (const m of src.matchAll(/\bbatchedInsert\(\s*\w+,\s*([A-Za-z_]\w*)/g)) {
    const ident = m[1] as string;
    const info = state.byExport.get(ident);
    if (info) {
      recordWriter(state, file, info);
    } else if (!isBatchedInsertDef) {
      // A parameter-typed table (backup restore's insertNamed): its
      // callers pass concrete tables in the same file.
      const callers = [
        ...src.matchAll(
          new RegExp(`\\b\\w+\\((?:'[^']+',\\s*)?(${[...state.byExport.keys()].join('|')}),`, 'g'),
        ),
      ];
      if (callers.length === 0) {
        state.errors.push(
          `${file}: unresolved batchedInsert target '${ident}' — no concrete-table ` +
            `callers in file (database.md §19)`,
        );
      } else {
        state.dynamicWriters.push(
          `${file}: batchedInsert ${ident} expands to ${[
            ...new Set(callers.map((c) => state.byExport.get(c[1] as string)?.table)),
          ].join(', ')}`,
        );
        for (const name of new Set(callers.map((c) => c[1] as string))) {
          recordWriter(state, file, state.byExport.get(name) as TableInfo);
        }
      }
    }
  }
}

function scanRawSqlWriters(state: AuditState, file: string, src: string): void {
  for (const template of src.matchAll(/sql`([^`]*)`/gs)) {
    for (const m of (template[1] ?? '').matchAll(
      /\b(?:insert into|delete from|update)\s+(?:only\s+)?"?([a-z_][a-z0-9_.]*)"?/gi,
    )) {
      const name = (m[1] as string).toLowerCase();
      if (name === 'skip') continue; // FOR UPDATE SKIP LOCKED
      if (name === 'set') continue; // ON CONFLICT DO UPDATE SET ...
      if (name === 'drizzle.__drizzle_migrations') {
        state.writersByClass.exempt++;
        state.writerCount++;
        continue;
      }
      const info = state.byTable.get(name.split('.').at(-1) as string);
      if (info) recordWriter(state, file, info);
      else {
        state.errors.push(
          `${file}: raw-SQL writer targets unknown table '${name}' — shard key ` +
            `unauditable (database.md §19)`,
        );
      }
    }
  }
}

function scanJoinsAndTransactions(state: AuditState, file: string, src: string): void {
  for (const m of src.matchAll(/\.(?:innerJoin|leftJoin|rightJoin|fullJoin)\(\s*([A-Za-z_]\w*)/g)) {
    state.joinCount++;
    const ident = m[1] as string;
    const info = state.byExport.get(ident);
    if (!info) {
      state.errors.push(`${file}: unresolved join target '${ident}' (database.md §19)`);
    } else if (info.cls !== 'scoped') {
      state.crossShardJoins.push(`${file}: join ${info.table} (${info.cls})`);
    }
  }
  // Tables written inside each .transaction(...) span
  // (paren-matched), named when ≥2 distinct tables.
  for (const txStart of src.matchAll(/\.transaction\(/g)) {
    let depth = 0;
    let end = src.length;
    for (let i = (txStart.index ?? 0) + txStart[0].length - 1; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')' && --depth === 0) {
        end = i;
        break;
      }
    }
    const span = src.slice(txStart.index, end);
    const txTables = new Set<string>();
    for (const m of span.matchAll(/\b\w+\s*\.\s*(?:insert|update|delete)\s*\(\s*([A-Za-z_]\w*)/g)) {
      const info = state.byExport.get(m[1] as string);
      if (info) txTables.add(info.table);
    }
    for (const m of span.matchAll(/\bbatchedInsert\(\s*\w+,\s*([A-Za-z_]\w*)/g)) {
      const info = state.byExport.get(m[1] as string);
      if (info) txTables.add(info.table);
    }
    if (txTables.size >= 2) {
      state.crossTableTransactions.push(`${file}: ${[...txTables].sort().join(' + ')}`);
    }
  }
}

export function auditDbWriters(
  schemaSources: readonly DbSource[],
  serverSources: readonly DbSource[],
): DbWriterAuditResult {
  const byExport = parseSchemaTables(schemaSources);
  const state: AuditState = {
    byExport,
    tableMaps: parseTableMaps(serverSources, byExport),
    byTable: new Map([...byExport.values()].map((info) => [info.table, info])),
    errors: [],
    writersByClass: { scoped: 0, legacy: 0, exempt: 0 },
    legacyWriterTables: new Set(),
    dynamicWriters: [],
    crossShardJoins: [],
    crossTableTransactions: [],
    writerCount: 0,
    joinCount: 0,
  };
  for (const { file, src } of serverSources) {
    scanDrizzleWriters(state, file, src);
    scanRawSqlWriters(state, file, src);
    scanJoinsAndTransactions(state, file, src);
  }
  const missing: string[] = [];
  for (const info of byExport.values()) {
    if (info.cls === 'legacy' || info.cls === 'unscoped') {
      missing.push(`workspace_id:${info.table}`);
    }
  }
  if (!schemaSources.some(({ src }) => /\bforeignKey\(/.test(src))) {
    missing.push('composite-fk:workspace_id');
  }
  for (const error of state.errors) missing.push(`unresolved:${error}`);
  missing.sort();
  return {
    writerCount: state.writerCount,
    writersByClass: state.writersByClass,
    legacyWriterTables: [...state.legacyWriterTables].sort(),
    dynamicWriters: state.dynamicWriters.sort(),
    joinCount: state.joinCount,
    crossShardJoins: state.crossShardJoins.sort(),
    crossTableTransactions: state.crossTableTransactions.sort(),
    shardReadiness: { ready: missing.length === 0, missing },
    errors: state.errors,
  };
}

/** Load the real schema + server sources for the audit CLI/test. */
export function loadDbWriterSources(root: string): {
  schemaSources: DbSource[];
  serverSources: DbSource[];
} {
  const dbDir = join(root, 'packages', 'server', 'src', 'db');
  const schemaSources = [
    ...readdirSync(dbDir)
      .filter((f) => f === 'schema.ts' || f.endsWith('-schema.ts'))
      .map((file) => ({ file, src: readFileSync(join(dbDir, file), 'utf8') })),
    ...readdirSync(join(dbDir, 'tables'))
      .filter((f) => f.endsWith('.ts'))
      .map((file) => ({
        file: `tables/${file}`,
        src: readFileSync(join(dbDir, 'tables', file), 'utf8'),
      })),
  ];
  const serverDir = join(root, 'packages', 'server', 'src');
  const serverSources: DbSource[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        // Schema sources load separately above; walking them again as
        // server writers double-counts (row 73: schema lives in db/).
        if (prefix === 'db/' && entry.name === 'tables') continue;
        walk(join(dir, entry.name), `${prefix}${entry.name}/`);
      } else if (
        entry.name.endsWith('.ts') &&
        !(prefix === 'db/' && (entry.name === 'schema.ts' || entry.name.endsWith('-schema.ts')))
      ) {
        serverSources.push({
          file: `${prefix}${entry.name}`,
          src: readFileSync(join(dir, entry.name), 'utf8'),
        });
      }
    }
  };
  walk(serverDir, '');
  return { schemaSources, serverSources };
}
