/**
 * Packaged-server migrator: applies the checked-in migrations
 * (`db/migrations/` in the server archive, beside this file) to
 * `MIGRATION_DATABASE_URL` / `DATABASE_URL`, so a self-hosted
 * archive provisions its own schema with no checkout and no
 * drizzle-kit. Run via the `dockflow-migrate` launcher.
 *
 * Bookkeeping matches drizzle-kit's (`drizzle.__drizzle_migrations`,
 * sha256 of the SQL file, journal `when` as `created_at`), so a
 * database migrated from a checkout and one migrated from the
 * archive recognise each other's work. Pending selection is by
 * hash, in journal order: a migration whose hash is recorded is
 * applied, whatever its journal timestamp says. Each migration
 * runs in its own transaction under a session advisory lock, so
 * concurrent migrators serialise and a failure leaves the
 * database at the last whole migration. The one exception is a
 * migration whose first line is `-- dockflow:non-transactional`:
 * `CREATE/DROP INDEX CONCURRENTLY` cannot run inside a transaction
 * block, so such a migration runs statement-by-statement outside
 * one (database.md §5). It may contain only idempotent concurrent
 * index statements (`IF NOT EXISTS` / `IF EXISTS`), so a failure
 * mid-file leaves no journal row and a re-run converges; anything
 * else under the marker, and any CONCURRENTLY without it, refuses
 * before executing.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Client } from 'pg';

export interface MigrationEntry {
  idx: number;
  when: number;
  tag: string;
}

export interface PlannedMigration extends MigrationEntry {
  hash: string;
  sql: string;
}

/** Parse and validate `meta/_journal.json`; throws naming the defect. */
export function parseMigrationJournal(text: string): MigrationEntry[] {
  const parsed = JSON.parse(text) as { entries?: unknown };
  if (!Array.isArray(parsed.entries) || parsed.entries.length === 0)
    throw new Error('migration journal: entries must be a non-empty array');
  const entries = parsed.entries.map((raw, position) => {
    const entry = raw as Partial<MigrationEntry>;
    if (
      typeof entry.idx !== 'number' ||
      typeof entry.when !== 'number' ||
      typeof entry.tag !== 'string' ||
      !/^\d{4}_[a-z0-9_-]+$/.test(entry.tag)
    )
      throw new Error(`migration journal: entry ${position} is malformed`);
    return { idx: entry.idx, when: entry.when, tag: entry.tag };
  });
  const ordered = [...entries].sort((a, b) => a.idx - b.idx);
  for (const [position, entry] of ordered.entries()) {
    if (entry.idx !== position)
      throw new Error(`migration journal: idx ${entry.idx} breaks the 0..n sequence`);
  }
  return ordered;
}

/** The hash drizzle-kit records for a migration file. */
export function migrationHash(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

/**
 * Hashes of earlier revisions of a migration file whose effect is
 * identical to the current file. A database that recorded a
 * superseded hash has the migration applied and must never re-run
 * the edited file. Entries are added only when a checked-in
 * migration is corrected in place (PLAN row 20: 0016 re-added
 * `workspaces.kind`/`storage_bytes`/`workspaces_kind` already added
 * by 0015, so fresh replay failed; the duplicates were removed).
 */
export const SUPERSEDED_MIGRATION_HASHES: Readonly<Record<string, readonly string[]>> = {
  '0016_workspace-backfill-doc-log': [
    'eeab24dbeb428f9ca0fb4b184a9193c2455943230791bdb87909dc9d4efed47d',
  ],
};

/** True when the journal records this migration under any known hash. */
export function migrationApplied(
  tag: string,
  sql: string,
  appliedHashes: ReadonlySet<string>,
): boolean {
  if (appliedHashes.has(migrationHash(sql))) return true;
  return (SUPERSEDED_MIGRATION_HASHES[tag] ?? []).some((hash) => appliedHashes.has(hash));
}

/**
 * Migrations still to apply, in journal order. Every journal entry
 * must have its SQL present — a partial archive fails closed here
 * rather than half-provisioning a database.
 */
export function planMigrations(
  entries: MigrationEntry[],
  sqlByTag: ReadonlyMap<string, string>,
  appliedHashes: ReadonlySet<string>,
): PlannedMigration[] {
  const planned: PlannedMigration[] = [];
  for (const entry of entries) {
    const sql = sqlByTag.get(entry.tag);
    if (sql === undefined) throw new Error(`migration ${entry.tag}: SQL file missing`);
    const hash = migrationHash(sql);
    if (!migrationApplied(entry.tag, sql, appliedHashes)) planned.push({ ...entry, hash, sql });
  }
  return planned;
}

/** Split a migration file on drizzle's statement breakpoints. */
export function splitMigrationStatements(sql: string): string[] {
  return sql
    .split('--> statement-breakpoint')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

export const NON_TRANSACTIONAL_MARKER = '-- dockflow:non-transactional';

export type MigrationExecutionMode = 'transactional' | 'non-transactional';

/** Execution mode declared by the migration file's first line. */
export function migrationExecutionMode(sql: string): MigrationExecutionMode {
  const firstLine = sql.split('\n', 1)[0]?.trim();
  return firstLine === NON_TRANSACTIONAL_MARKER ? 'non-transactional' : 'transactional';
}

const CONCURRENT_INDEX = /^create\s+(unique\s+)?index\s+concurrently\s+if\s+not\s+exists\b/i;
const CONCURRENT_DROP = /^drop\s+index\s+concurrently\s+if\s+exists\b/i;

/**
 * Statements of a migration, validated for its execution mode.
 * Non-transactional migrations are concurrent-index-only and
 * idempotent; transactional migrations must not smuggle in a
 * CONCURRENTLY statement that Postgres would refuse mid-transaction.
 */
export function validatedMigrationStatements(migration: PlannedMigration): string[] {
  const mode = migrationExecutionMode(migration.sql);
  const statements = splitMigrationStatements(migration.sql)
    .map((statement) =>
      statement
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement.length > 0);
  if (mode === 'non-transactional') {
    if (statements.length === 0)
      throw new Error(`migration ${migration.tag}: non-transactional migration has no statements`);
    for (const statement of statements) {
      if (!CONCURRENT_INDEX.test(statement) && !CONCURRENT_DROP.test(statement))
        throw new Error(
          `migration ${migration.tag}: non-transactional migrations may only contain ` +
            'CREATE [UNIQUE] INDEX CONCURRENTLY IF NOT EXISTS / DROP INDEX CONCURRENTLY ' +
            `IF EXISTS, got: ${statement.slice(0, 80)}`,
        );
    }
  } else {
    for (const statement of statements) {
      if (/\bconcurrently\b/i.test(statement))
        throw new Error(
          `migration ${migration.tag}: CONCURRENTLY cannot run in a transaction; ` +
            `mark the file ${NON_TRANSACTIONAL_MARKER} on its first line`,
        );
    }
  }
  return statements;
}

export interface MigrationClient {
  query(text: string, params?: unknown[]): Promise<unknown>;
}

/**
 * Apply one planned migration and record it in the journal.
 * Transactional migrations commit DDL + journal row together;
 * non-transactional (concurrent index) migrations run each
 * idempotent statement outside a transaction and record the
 * journal row last, so an interrupted run re-applies cleanly.
 */
export async function applyMigration(
  client: MigrationClient,
  migration: PlannedMigration,
): Promise<void> {
  const statements = validatedMigrationStatements(migration);
  const record = () =>
    client.query('insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)', [
      migration.hash,
      migration.when,
    ]);
  if (migrationExecutionMode(migration.sql) === 'non-transactional') {
    for (const statement of statements) await client.query(statement);
    await record();
    return;
  }
  await client.query('begin');
  try {
    for (const statement of statements) await client.query(statement);
    await record();
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch((rollbackError: unknown) => {
      ignoreCaughtError(
        'apply migration rollback',
        rollbackError,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    throw error;
  }
}

/**
 * Role separation guard (database.md §5): with
 * `DATABASE_RLS_ENFORCEMENT=enforce` the migrator must not run as
 * the app role and must bypass RLS (the migrator owns the tables;
 * the app role is non-owner NOBYPASSRLS). `warn`/`off` keep the
 * single-role dev/host shape working; an invalid value refuses.
 */
export async function assertMigratorRole(
  client: MigrationClient & {
    query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  },
  env: Record<string, string | undefined>,
): Promise<void> {
  const mode = env.DATABASE_RLS_ENFORCEMENT?.trim() || 'warn';
  if (mode !== 'warn' && mode !== 'enforce' && mode !== 'off')
    throw new Error(
      `DATABASE_RLS_ENFORCEMENT must be warn|enforce|off, got ${JSON.stringify(mode)}`,
    );
  if (mode !== 'enforce') return;
  const appRole = env.DATABASE_APP_ROLE?.trim() || 'dockflow_app';
  const result = await client.query(
    'select current_user as name, rolsuper, rolbypassrls from pg_roles where rolname = current_user',
  );
  const row = result.rows[0];
  if (!row) throw new Error('migrator role check: current role not found in pg_roles');
  if (row.name === appRole)
    throw new Error(
      `migrator must not run as the app role ${appRole} under DATABASE_RLS_ENFORCEMENT=enforce; ` +
        'set MIGRATION_DATABASE_URL to the migrator role (bun run db:roles provisions it)',
    );
  if (row.rolsuper !== true && row.rolbypassrls !== true)
    throw new Error(
      `migrator role ${String(row.name)} must be BYPASSRLS (it owns the tables) under ` +
        'DATABASE_RLS_ENFORCEMENT=enforce; run bun run db:roles -- --apply on the host',
    );
}

/**
 * Migrator connection string: `MIGRATION_DATABASE_URL` first, then
 * `DATABASE_URL`, in UTC with a stable `application_name` — the
 * same session contract as the checkout migrator
 * (`packages/client/src/db/migrator-url.ts`, which the raw archive
 * file cannot import). `lock_timeout` makes a queued ACCESS
 * EXCLUSIVE fail fast instead of blocking the app behind it, and
 * `row_security=off` makes data migrations error instead of
 * silently updating zero rows under RLS (database.md §5/§15) —
 * identical to the checkout migrator's PGOPTIONS contract.
 */
export function migratorConnectionString(env: Record<string, string | undefined>): string {
  const base = env.MIGRATION_DATABASE_URL?.trim() || env.DATABASE_URL?.trim();
  if (!base) throw new Error('set MIGRATION_DATABASE_URL or DATABASE_URL to migrate');
  const url = new URL(base);
  const existing = url.searchParams.get('options');
  const required =
    '-c TimeZone=UTC -c application_name=dockflow-migrator ' +
    '-c search_path=app,auth,system,public,pg_temp -c lock_timeout=5000 -c row_security=off';
  url.searchParams.set('options', existing ? `${existing} ${required}` : required);
  return url.toString();
}

/** Migrations directory: `--dir`, beside this file, or under cwd. */
export function resolveMigrationsDir(argv: string[], cwd: string, here: string): string {
  const at = argv.indexOf('--dir');
  const candidates =
    at >= 0 && argv[at + 1]
      ? [path.resolve(cwd, argv[at + 1] as string)]
      : [path.join(here, 'migrations'), path.join(cwd, 'db', 'migrations')];
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, 'meta', '_journal.json'))) return candidate;
  }
  throw new Error(`no migrations found (looked in: ${candidates.join(', ')})`);
}

if (import.meta.main) {
  const dir = resolveMigrationsDir(process.argv.slice(2), process.cwd(), import.meta.dir);
  const entries = parseMigrationJournal(
    readFileSync(path.join(dir, 'meta', '_journal.json'), 'utf8'),
  );
  const sqlByTag = new Map<string, string>();
  for (const entry of entries) {
    const file = path.join(dir, `${entry.tag}.sql`);
    if (existsSync(file)) sqlByTag.set(entry.tag, readFileSync(file, 'utf8'));
  }
  // Fail before connecting when the archive is incomplete.
  planMigrations(entries, sqlByTag, new Set());

  const client = new Client({ connectionString: migratorConnectionString(process.env) });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock(hashtext('dockflow-migrator'))");
    try {
      await client.query('create schema if not exists drizzle');
      await client.query(
        'create table if not exists drizzle.__drizzle_migrations ' +
          '(id serial primary key, hash text not null, created_at bigint)',
      );
      const applied = await client.query<{ hash: string }>(
        'select hash from drizzle.__drizzle_migrations',
      );
      const pending = planMigrations(
        entries,
        sqlByTag,
        new Set(applied.rows.map((row) => row.hash)),
      );
      await assertMigratorRole(client, process.env);
      for (const migration of pending) {
        try {
          await applyMigration(client, migration);
        } catch (error) {
          throw new Error(`migration ${migration.tag} failed: ${String(error)}`);
        }
        console.log(`dockflow-migrate: applied ${migration.tag}`);
      }
      console.log(
        `dockflow-migrate: ${pending.length} applied, ${entries.length - pending.length} already present`,
      );
    } finally {
      await client
        .query("select pg_advisory_unlock(hashtext('dockflow-migrator'))")
        .catch((error: unknown) => {
          ignoreCaughtError(
            'resolve migrations dir in migrate',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
    }
  } finally {
    await client.end().catch((error: unknown) => {
      ignoreCaughtError(
        'resolve migrations dir in migrate',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}
