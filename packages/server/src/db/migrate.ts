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
 * database at the last whole migration.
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
      for (const migration of pending) {
        await client.query('begin');
        try {
          for (const statement of splitMigrationStatements(migration.sql)) {
            await client.query(statement);
          }
          await client.query(
            'insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)',
            [migration.hash, migration.when],
          );
          await client.query('commit');
        } catch (error) {
          await client.query('rollback').catch((error: unknown) => {
            ignoreCaughtError(
              'resolve migrations dir in migrate',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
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
