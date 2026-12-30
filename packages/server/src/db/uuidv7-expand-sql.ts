/**
 * Expand-phase SQL for migrating a legacy serial PK to UUIDv7
 * (PLAN row 67, issue #305) — the safe first step of expand–contract:
 *
 * 1. Expand (this SQL): add a nullable `uuid_id` column, backfill it
 *    with a UUIDv7 whose timestamp comes from the row's `created_at`
 *    (so backfilled ids sort by creation time like native v7 ids),
 *    and add a unique index. The serial `id` stays the PK; existing
 *    reads/writes keep working unchanged.
 * 2. Dual-write/dual-read in app code: new rows mint `uuid_id` via
 *    `uuidv7ExpandColumn()`'s `$defaultFn`; APIs may expose it.
 * 3. Contract (a later, separately reviewed migration, only after
 *    step 2 is verified in production): `uuid_id` becomes NOT NULL,
 *    FKs repoint, the serial PK and its sequence drop.
 *
 * Nothing here drops or retypes anything, and every statement is
 * idempotent (`IF NOT EXISTS` / `WHERE uuid_id IS NULL`), so the
 * expand migration is safe to re-run and safe to roll forward from.
 * Table/column names are validated as plain identifiers because they
 * are interpolated — this generator only ever receives literals from
 * checked-in migrations, never user input.
 */
export function uuidv7ExpandSql(table: string, createdAtColumn = 'created_at'): string {
  for (const identifier of [table, createdAtColumn]) {
    if (!/^[a-z][a-z0-9_]*$/.test(identifier)) {
      throw new RangeError(`uuidv7ExpandSql: not a plain identifier: ${identifier}`);
    }
  }
  return [
    `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "uuid_id" uuid;`,
    `UPDATE "${table}" SET "uuid_id" = (`,
    `  substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)`,
    `  || '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)`,
    `  || '-' || substr(hex, 21, 12)`,
    `)::uuid`,
    `FROM (`,
    `  SELECT "id",`,
    `    lpad(to_hex((extract(epoch from "${createdAtColumn}") * 1000)::bigint), 12, '0')`,
    `      || substr(replace(gen_random_uuid()::text, '-', ''), 13, 20) AS hex`,
    `  FROM "${table}" WHERE "uuid_id" IS NULL`,
    `) AS backfill`,
    `WHERE "${table}"."id" = backfill."id" AND "${table}"."uuid_id" IS NULL;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "${table}_uuid_id_idx" ON "${table}" ("uuid_id");`,
  ].join('\n');
}

/**
 * Every legacy serial-PK table (the db-audit ratchet,
 * `.dev/scripts/db-audit.ts` LEGACY_SERIAL_TABLES — a unit test pins
 * the two lists equal) with the timestamp column its backfill mints
 * UUIDv7s from. `video_bookmarks` (0014), `chat_messages` (0022) and
 * `diagrams` (0023) expanded first; migration 0043 expands the
 * remaining 30 and re-runs the idempotent backfill + mint trigger
 * over all 33, so a host that converged by `db:push` (column added,
 * existing rows still null) fills its nulls too.
 */
export const UUIDV7_EXPAND_TABLES: readonly { table: string; timestampColumn: string }[] = [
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
].map((table) => ({
  table,
  // music_history has no created_at; played_at is its row time.
  timestampColumn: table === 'music_history' ? 'played_at' : 'created_at',
}));

/**
 * Full expand convergence for all 33 tables, as statements: the
 * `dockflow_private.mint_uuid_id()` trigger function, then per table
 * the expand SQL above plus a BEFORE INSERT trigger that mints
 * `uuid_id` when the writer left it null. The trigger is the
 * dual-write guarantee: app writes already mint via
 * `uuidv7ExpandColumn()`, and raw/seed/previous-version inserts
 * cannot produce a fresh null either, so the contract phase's
 * zero-null check converges instead of chasing writers. An explicit
 * `uuid_id` is preserved untouched. Idempotent throughout; run by
 * migration 0043 and by `bun run db:push` after the schema push, so
 * both convergence paths land the same state.
 */
export function uuidv7ExpandConvergenceStatements(): string[] {
  const statements = [
    'CREATE SCHEMA IF NOT EXISTS dockflow_private',
    'GRANT USAGE ON SCHEMA dockflow_private TO PUBLIC',
    [
      'CREATE OR REPLACE FUNCTION dockflow_private.mint_uuid_id() RETURNS trigger',
      'LANGUAGE plpgsql',
      'SET search_path = app, auth, system, public, pg_temp',
      'AS $$',
      'DECLARE',
      '  hex text;',
      'BEGIN',
      '  IF NEW.uuid_id IS NOT NULL THEN',
      '    RETURN NEW;',
      '  END IF;',
      "  hex := lpad(to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 12, '0')",
      "    || substr(replace(gen_random_uuid()::text, '-', ''), 13, 20);",
      '  NEW.uuid_id := (',
      "    substr(hex, 1, 8) || '-' || substr(hex, 9, 4) || '-7' || substr(hex, 14, 3)",
      "    || '-' || substr('89ab', 1 + floor(random() * 4)::int, 1) || substr(hex, 18, 3)",
      "    || '-' || substr(hex, 21, 12)",
      '  )::uuid;',
      '  RETURN NEW;',
      'END;',
      '$$',
    ].join('\n'),
  ];
  for (const { table, timestampColumn } of UUIDV7_EXPAND_TABLES) {
    statements.push(
      ...uuidv7ExpandSql(table, timestampColumn)
        .split(';\n')
        .map((statement) => statement.replace(/;$/, '')),
      `DROP TRIGGER IF EXISTS "${table}_mint_uuid_id" ON "${table}"`,
      `CREATE TRIGGER "${table}_mint_uuid_id" BEFORE INSERT ON "${table}" ` +
        'FOR EACH ROW EXECUTE FUNCTION dockflow_private.mint_uuid_id()',
    );
  }
  return statements;
}

/** The convergence statements as one multi-statement SQL string. */
export function uuidv7ExpandConvergenceSql(): string {
  return `${uuidv7ExpandConvergenceStatements().join(';\n')};\n`;
}
