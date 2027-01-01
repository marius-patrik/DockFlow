/**
 * Static database-design audit (.agents/requirements/database-design.md).
 * Checks every Drizzle table in packages/client/src/db/*-schema.ts + schema.ts +
 * packages/client/src/db/tables/*.ts (one-table files, TODO 28) for:
 *  - owner scoping (user_id / workspace_id / parent FK / auth table)
 *  - an index whose first column covers each FK / owner column,
 *    including the `workspaceIdColumn()` helper FK (RLS policy
 *    column, database.md §6: workspace_id first)
 *  - timestamptz (withTimezone) on app tables
 *  - UUIDv7 PKs on new user-visible tables (issue #305): serial-family
 *    PKs are allowed only on the legacy allowlist below — a ratchet
 *    that only shrinks. New tables use `uuidv7PrimaryKey()` from
 *    `packages/server/src/db/uuidv7.ts`; bare `uuid('id')` (e.g. `.defaultRandom()`,
 *    which is UUIDv4) is rejected, whatever the PK column is named,
 *    as is an integer PK (bigint identity is the internal
 *    append-only key). Existing serial tables migrate
 *    only when touched for another reason — when one does, remove it
 *    from the allowlist in the same change (stale entries fail).
 *  - constraints model (database.md §14, PLAN row 10): no PG enums
 *    (frozen sets are text + CHECK; a user-editable/metadata set is a
 *    lookup table), and a range/booking table (range column or a
 *    starts/ends pair) carries an EXCLUDE constraint (btree_gist)
 *    so overlaps are refused by the database, not by app code.
 *  - wall-clock model (database.md §13, PLAN row 13): a naive
 *    timestamp / local wall-clock column (calendar/reminder intent)
 *    sits beside a zone-name column in the same table; instants stay
 *    timestamptz (checked above).
 *  - shard-readiness (database.md §19, PLAN row 18): every app table
 *    carries `workspace_id` (the future shard key), except auth
 *    tables, GLOBAL_TABLES, `workspaces` itself (its id is the key)
 *    and the LEGACY_NON_WORKSPACE_TABLES ratchet below — entries are
 *    only ever removed as tables gain the column, never added, and
 *    stale entries fail.
 * Exit 1 on any violation.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The 32 tables that already had `serial('id')` PKs when the UUIDv7
 * rule landed (2026-12-28). Ratchet: entries are only ever removed
 * (as tables migrate), never added — a new table with a serial PK
 * fails this audit instead of joining the list.
 */
export const LEGACY_SERIAL_TABLES: readonly string[] = [
  'blender_scenes',
  'browser_bookmarks',
  'browser_downloads',
  'browser_history',
  'cad_designs',
  'clipboard_items',
  'conversations',
  'db_connections',
  'diagrams',
  'document_states',
  'illustrator_documents',
  'music_acquisitions',
  'music_blocks',
  'music_follows',
  'music_history',
  'music_playlists',
  'music_podcast_bookmarks',
  'music_podcast_episodes',
  'music_podcasts',
  'music_reports',
  'music_share_comments',
  'music_share_likes',
  'music_shares',
  'music_stations',
  'music_tracks',
  'pdf_annotations',
  'presentations',
  'sheet_workbooks',
  'ssh_hosts',
  'video_bookmarks',
  'video_library_items',
  'video_playlists',
];

/**
 * Tables that are global by design and carry no owner column:
 * ownership is enforced through the referencing rows. `blobs` is
 * content-addressed (DB-8) — identical bytes are one object whoever
 * uploaded them; `file_versions`/`media_derivatives` carry the
 * workspace scoping. `oauth_clients` is the dynamic-registration
 * registry of public clients (database.md §22): a client exists
 * before any grant and is shared across workspaces; the tenant
 * rows are the grants/codes/refresh tokens referencing it.
 * Entries need the same justification; this is
 * not a way to skip scoping on tenant data.
 */
export const GLOBAL_TABLES: readonly string[] = [
  'blobs',
  // Dynamically registered OAuth public clients: no owner, no
  // workspace; grants/codes carry the tenant binding (§22).
  'oauth_clients',
];

/** Tables global by design or the shard root: no workspace_id. */
export const NON_WORKSPACE_EXEMPT_TABLES: readonly string[] = [...GLOBAL_TABLES, 'workspaces'];

/**
 * The 20 app tables that still have no `workspace_id` since the
 * shard-readiness ratchet landed (2026-12-29, PLAN row 18). Ratchet:
 * entries are only ever removed (as the workspace_id backfill,
 * PLAN row 50, reaches them), never added — a new table without
 * `workspace_id` fails this audit instead of joining the list.
 */
export const LEGACY_NON_WORKSPACE_TABLES: readonly string[] = [
  'browser_bookmarks',
  'browser_downloads',
  'browser_history',
  'browser_sessions',
  'clipboard_items',
  'github_connections',
  'host_capability_grants',
  'keychain_items',
  'keychain_shares',
  'keychain_vaults',
  'music_blocks',
  'music_follows',
  'music_reports',
  'music_share_comments',
  'music_share_likes',
  'music_shares',
  'music_social_profiles',
  'plugin_scope_state',
  'service_keys',
  'user_settings',
];

export interface DbAuditResult {
  tableCount: number;
  serialCount: number;
  workspaceScopedCount: number;
  errors: string[];
}

function checkIdColumn(
  table: string,
  block: string,
  legacy: ReadonlySet<string>,
  serialTables: Set<string>,
  errors: string[],
): void {
  // A column definition ends at the next column (same bound as the FK
  // scan in checkScoping), so .primaryKey() is attributed to the
  // column that declares it, whatever the column is named: renaming
  // the PK off 'id' (serial('widget_id'), uuid('widget_id')
  // .defaultRandom(), integer identity) must not bypass the ratchet
  // (database.md §12: no sequential ids in URLs/API/MCP surfaces).
  const pkDefs = [
    ...block.matchAll(
      /(\w+): (smallserial|serial|bigserial|integer|uuid)\('([^']+)'\)(?:(?!\n {4}\w+:)[\s\S])*?\.primaryKey\(\)(?:(?!\n {4}\w+:)[\s\S])*?(?=\n {4}\w+:|$)/g,
    ),
  ];
  for (const [definition, , kind, column] of pkDefs) {
    if (kind === 'smallserial' || kind === 'serial' || kind === 'bigserial') {
      serialTables.add(table);
      if (!legacy.has(table)) {
        errors.push(
          `${table}: new serial PK forbidden — new user-visible tables use ` +
            `uuidv7PrimaryKey() from packages/server/src/db/uuidv7.ts (legacy serial ratchet ` +
            `${legacy.size}, only shrinks; do not add to the allowlist)`,
        );
      }
    } else if (kind === 'integer') {
      // bigint GENERATED ALWAYS AS IDENTITY stays the sanctioned
      // internal append-only key (§12); an int4 identity/serial PK
      // on a new table is a sequential user-visible id.
      errors.push(
        `${table}: integer PK '${column}' forbidden — new user-visible tables use ` +
          `uuidv7PrimaryKey() from packages/server/src/db/uuidv7.ts; internal ` +
          `append-only tables use bigint identity`,
      );
    } else if (
      kind === 'uuid' &&
      !block.includes('uuidv7') &&
      // A uuid PK that is also an FK (subtype node_id -> nodes.id,
      // documents/sheets/media_assets) inherits the parent UUIDv7
      // identity; nothing is minted here.
      !definition.includes('.references(') &&
      !/\.primaryKey\(\)\s*\.references\(\(\) => nodes\.id/.test(block)
    ) {
      errors.push(
        `${table}: uuid('${column}') PK must be UUIDv7 via uuidv7PrimaryKey() ` +
          `from packages/server/src/db/uuidv7.ts (defaultRandom() is UUIDv4)`,
      );
    }
  }
}

function checkScoping(table: string, block: string, isAuth: boolean, errors: string[]): boolean {
  const ownerCols = [...block.matchAll(/(\w+): (?:text|uuid)\('(\w+_id)'\)/g)].map((m) => m[1]);
  // A column's definition ends at the next column: without that bound
  // a plain text column (host_capability_grants.host) inherits the
  // .references() of a later column and reads as an unindexed FK.
  const fkCols = [
    ...block.matchAll(
      /(\w+): (?:text|integer|uuid)\('(\w+)'\)(?:(?!\n {4}\w+:)[\s\S])*?\.references\(/g,
    ),
  ].map((m) => m[1]);
  // A composite primary key / unique constraint is a btree whose
  // first column serves the same searches as a standalone index
  // (idempotency_keys PK (workspace_id, actor_id, key), service_keys
  // unique (user_id, service)), so its first column counts as indexed
  // and dropping a prefix-redundant plain index keeps the
  // FK/workspace rule met.
  const indexedFirst = new Set([
    ...[...block.matchAll(/(?:index|uniqueIndex|unique)\('[^']+'\)\s*\.on\(\s*table\.(\w+)/g)].map(
      (m) => m[1],
    ),
    ...[...block.matchAll(/primaryKey\(\{\s*columns:\s*\[\s*table\.(\w+)/g)].map((m) => m[1]),
  ]);
  const pkCols = new Set(
    [
      ...block.matchAll(
        /(\w+): (?:text|integer|serial|bigserial|smallserial|uuid)\('[^']+'\)(?:(?!\n {4}\w+:)[\s\S])*?\.primaryKey\(\)/g,
      ),
    ].map((m) => m[1]),
  );
  // A column-level .unique() is a unique index starting with that
  // column (keychain_vaults.user_id), so it satisfies the FK index rule.
  const compositePkFirst = block.match(/primaryKey\(\{\s*columns:\s*\[\s*table\.(\w+)/)?.[1];
  if (compositePkFirst) pkCols.add(compositePkFirst);
  const uniqueCols = new Set(
    [
      ...block.matchAll(
        /(\w+): (?:text|integer|uuid)\('[^']+'\)(?:(?!\n {4}\w+:)[\s\S])*?\.unique\(\)/g,
      ),
    ].map((m) => m[1]),
  );
  // `workspaceId: workspaceIdColumn()` (or the parent-derived
  // `parentWorkspaceIdColumn()`) is an FK to workspaces.id built
  // by a helper, so the text/uuid('..._id') patterns above never see
  // it. It is the RLS policy column: database.md §6 requires an index
  // with workspace_id first on every table that carries it.
  const workspaceCols = [...block.matchAll(/(\w+): (?:parent)?[wW]orkspaceIdColumn\(/g)].map(
    (m) => m[1],
  );
  if (
    !isAuth &&
    !GLOBAL_TABLES.includes(table) &&
    ownerCols.length === 0 &&
    fkCols.length === 0 &&
    workspaceCols.length === 0
  ) {
    errors.push(`${table}: no owner/FK scoping column`);
  }
  for (const col of new Set([...fkCols])) {
    if (col && !indexedFirst.has(col) && !pkCols.has(col) && !uniqueCols.has(col)) {
      errors.push(`${table}: FK column ${col} has no index starting with it`);
    }
  }
  for (const col of new Set(workspaceCols)) {
    if (col && !indexedFirst.has(col)) {
      errors.push(
        `${table}: workspace_id column ${col} has no index starting with it ` +
          `(RLS policy column, database.md §6)`,
      );
    }
  }
  const workspaceScoped =
    workspaceCols.length > 0 || /\b(?:text|uuid)\('workspace_id'\)/.test(block);
  if (/integer\('size_bytes'\)/.test(block)) {
    errors.push(`${table}: size_bytes must be bigint (int4 overflows >2GiB)`);
  }
  if (!isAuth) {
    for (const m of block.matchAll(/timestamp\('(\w+)'\)/g)) {
      errors.push(`${table}.${m[1]}: timestamp without withTimezone`);
    }
  }
  return workspaceScoped;
}

/** §14/§13 model gates for one table block (see header). */
function checkConstraintsModel(table: string, block: string, errors: string[]): void {
  const rangeColumn = block.match(
    /\b(tstzrange|tsrange|daterange|int4range|int8range|numrange)\s*\(/,
  );
  const startsEnds =
    /'(starts_at|start_at|valid_from|from_at)'/.test(block) &&
    /'(ends_at|end_at|valid_to|to_at)'/.test(block);
  if ((rangeColumn || startsEnds) && !/exclude/i.test(block)) {
    errors.push(
      `${table}: range/booking shape without an EXCLUDE constraint — overlapping ` +
        `ranges are refused with EXCLUDE (btree_gist) in the schema + migration ` +
        `(database.md §14), not by app-side checks`,
    );
  }
  const wallClock =
    /timestamp\('[^']+',\s*\{[^}]*withTimezone:\s*false/.test(block) ||
    /'(wall_clock|local_time|local_at|starts_local|remind_at_local)'/.test(block) ||
    /^(calendar|reminder)/.test(table);
  if (wallClock && !/'(time_zone|zone|zone_name|tz)'/.test(block)) {
    errors.push(
      `${table}: wall-clock intent without a zone-name column — model it as ` +
        `timestamp + zone name (database.md §13); instants are timestamptz`,
    );
  }
}

export function auditDbSources(
  sources: readonly { file: string; src: string }[],
  legacySerialTables: readonly string[] = LEGACY_SERIAL_TABLES,
  // Synthetic-source callers that pass an explicit serial ratchet get
  // no workspace ratchet unless they pass one; the real-schema call
  // (all defaults) enforces both.
  legacyNonWorkspaceTables: readonly string[] = legacySerialTables === LEGACY_SERIAL_TABLES
    ? LEGACY_NON_WORKSPACE_TABLES
    : [],
): DbAuditResult {
  const legacy = new Set(legacySerialTables);
  const legacyNonWorkspace = new Set(legacyNonWorkspaceTables);
  const errors: string[] = [];
  const serialTables = new Set<string>();
  const nonWorkspaceTables = new Set<string>();
  let tableCount = 0;
  let workspaceScopedCount = 0;

  for (const { file, src } of sources) {
    if (/\bpgEnum\s*\(/.test(src)) {
      errors.push(
        `${file}: PG enum forbidden — frozen sets are text + CHECK, ` +
          `user-editable/metadata sets are lookup tables (database.md §14)`,
      );
    }
    // Split into pgTable blocks by export const.
    const blocks = src.split(
      /(?=export const \w+ = (?:pgTable|(?:app|auth|system)Schema\s*\.\s*table)\()/,
    );
    for (const block of blocks) {
      const head = block.match(
        /export const (\w+) = (?:pgTable|(?:app|auth|system)Schema\s*\.\s*table)\(\s*'([^']+)'/,
      );
      const table = head?.[2];
      if (!table) continue;
      tableCount++;
      checkIdColumn(table, block, legacy, serialTables, errors);
      checkConstraintsModel(table, block, errors);
      const isAuth = file === 'auth-schema.ts';
      const workspaceScoped = checkScoping(table, block, isAuth, errors);
      if (workspaceScoped) workspaceScopedCount++;
      else if (!isAuth && !NON_WORKSPACE_EXEMPT_TABLES.includes(table)) {
        nonWorkspaceTables.add(table);
        if (!legacyNonWorkspace.has(table)) {
          errors.push(
            `${table}: no workspace_id — shard-readiness (database.md §19) requires ` +
              `workspace_id on every app table (legacy ratchet ${legacyNonWorkspace.size}, ` +
              `only shrinks; do not add to the allowlist)`,
          );
        }
      }
    }
  }

  if (serialTables.size > legacy.size) {
    errors.push(`serial PK ratchet exceeded: ${serialTables.size} > ${legacy.size} legacy tables`);
  }
  for (const table of legacy) {
    if (!serialTables.has(table)) {
      errors.push(
        `${table}: stale LEGACY_SERIAL_TABLES entry (no serial PK anymore) — ` +
          `remove it so the ratchet shrinks`,
      );
    }
  }

  for (const table of legacyNonWorkspace) {
    if (!nonWorkspaceTables.has(table)) {
      errors.push(
        `${table}: stale LEGACY_NON_WORKSPACE_TABLES entry (workspace_id present ` +
          `or table gone) — remove it so the ratchet shrinks`,
      );
    }
  }

  return { tableCount, serialCount: serialTables.size, workspaceScopedCount, errors };
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..', '..');
  const dir = join(root, 'packages', 'server', 'src', 'db');
  const sources = [
    ...readdirSync(dir)
      .filter((f) => f === 'schema.ts' || f.endsWith('-schema.ts'))
      .map((file) => ({ file, src: readFileSync(join(dir, file), 'utf8') })),
    ...readdirSync(join(dir, 'tables'))
      .filter((f) => f.endsWith('.ts'))
      .map((file) => ({
        file: `tables/${file}`,
        src: readFileSync(join(dir, 'tables', file), 'utf8'),
      })),
  ];
  const { tableCount, serialCount, workspaceScopedCount, errors } = auditDbSources(sources);
  // Writer inventory + shard-readiness (database.md §19): every
  // server write classified by shard key, unresolved targets fail.
  const { auditDbWriters, loadDbWriterSources } = await import('./db-writer-audit');
  const { schemaSources, serverSources } = loadDbWriterSources(root);
  const writers = auditDbWriters(schemaSources, serverSources);
  const allErrors = [...errors, ...writers.errors];
  for (const error of allErrors) console.error(`ERROR ${error}`);
  console.log(
    `db-audit: ${tableCount} tables, ${serialCount}/${LEGACY_SERIAL_TABLES.length} ` +
      `legacy serial PKs (UUIDv7 ratchet, only shrinks), ${workspaceScopedCount} ` +
      `workspace-scoped / ${LEGACY_NON_WORKSPACE_TABLES.length} legacy without ` +
      `workspace_id (shard ratchet, only shrinks), ${allErrors.length} errors`,
  );
  console.log(
    `db-writers: ${writers.writerCount} writers ` +
      `(${writers.writersByClass.scoped} workspace-scoped, ` +
      `${writers.writersByClass.legacy} legacy across ${writers.legacyWriterTables.length} tables, ` +
      `${writers.writersByClass.exempt} exempt), ${writers.dynamicWriters.length} dynamic, ` +
      `${writers.joinCount} joins (${writers.crossShardJoins.length} cross-shard named), ` +
      `${writers.crossTableTransactions.length} cross-table transactions named, ` +
      `shard-ready: ${writers.shardReadiness.ready} ` +
      `(missing: ${writers.shardReadiness.missing.join(', ')})`,
  );
  process.exit(allErrors.length > 0 ? 1 : 0);
}
