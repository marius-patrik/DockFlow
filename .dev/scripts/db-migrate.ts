import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { migratorUrl } from '../../packages/client/src/db/migrator-url';
import {
  applyMigration,
  assertMigratorRole,
  parseMigrationJournal,
  planMigrations,
  SUPERSEDED_MIGRATION_HASHES,
} from '../../packages/server/src/db/migrate';

/**
 * `bun run db:migrate` — reviewed migrations under a session advisory
 * lock (database.md §5) so concurrent deploys cannot race the
 * migrator. The lock connection runs as the migrator role in UTC
 * with `application_name=dockflow-migrator` (`migratorUrl`), the same
 * session contract drizzle-kit gets from `drizzle.config.ts`.
 *
 * The checkout migrator applies the same journal through the same
 * code as the packaged archive migrator
 * (`packages/server/src/db/migrate.ts`): transactional migrations
 * commit DDL + journal row together, `-- dockflow:non-transactional`
 * migrations run idempotent CREATE/DROP INDEX CONCURRENTLY outside
 * a transaction (database.md §5). Session contract via
 * `migratorUrl`: `lock_timeout` (a queued ACCESS EXCLUSIVE fails
 * fast, never blocks the app) and `row_security=off` (data
 * migrations as the BYPASSRLS migrator error instead of silently
 * updating zero rows). Under `DATABASE_RLS_ENFORCEMENT=enforce` it
 * refuses to run as the app role.
 *
 * `--record-applied-through <tag>` is the baseline adoption step for a
 * database whose schema was converged by `db:push` (the serving host):
 * it verifies every table the recorded migrations create already
 * exists, then writes the drizzle journal rows without executing DDL,
 * so the next `db:migrate` applies only newer migrations. It refuses
 * when the schema is missing tables or the journal already holds
 * unknown/newer entries — recording is never a guess.
 */
export const MIGRATOR_LOCK_KEY = 'dockflow-migrator';

export function migratorLockSql(): { lock: string; unlock: string } {
  return {
    lock: `select pg_advisory_lock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
    unlock: `select pg_advisory_unlock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
  };
}

/** Child env for drizzle-kit: session lock/RLS contract via PGOPTIONS. */
export function migratorChildEnv(
  env: Record<string, string | undefined>,
): Record<string, string | undefined> {
  const contract = '-c lock_timeout=5000 -c row_security=off';
  const existing = env.PGOPTIONS?.trim();
  return { ...env, PGOPTIONS: existing ? `${existing} ${contract}` : contract };
}

export interface MigrationJournalEntry {
  idx: number;
  when: number;
  tag: string;
}

/** Drizzle's journal hash: sha256 hex of the migration file content. */
export function migrationHash(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

/** Tables a migration creates — the convergence evidence for recording. */
export function migrationCreatedTables(sql: string): string[] {
  return [...sql.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? "([a-z0-9_]+)"/gi)].map(
    (match) => match[1] as string,
  );
}

export interface RecordAppliedPlan {
  /** Entries to insert into the journal, in order. */
  record: { tag: string; hash: string; when: number }[];
  /** Tables that must already exist before recording is allowed. */
  requiredTables: string[];
}

/**
 * Plan a `--record-applied-through` run. Pure: journal + file contents
 * + existing journal hashes in, plan or refusal out.
 */
export function planRecordApplied(input: {
  entries: readonly MigrationJournalEntry[];
  sqlByTag: Readonly<Record<string, string>>;
  throughTag: string;
  existingHashes: readonly string[];
}): RecordAppliedPlan {
  const throughIndex = input.entries.findIndex((entry) => entry.tag === input.throughTag);
  if (throughIndex < 0) {
    throw new Error(
      `unknown migration tag ${input.throughTag}; known tags: ${input.entries.map((e) => e.tag).join(', ')}`,
    );
  }
  const knownHashes = new Map<string, string>();
  for (const entry of input.entries) {
    const sql = input.sqlByTag[entry.tag];
    if (sql === undefined) throw new Error(`missing migration file for ${entry.tag}`);
    knownHashes.set(migrationHash(sql), entry.tag);
    // A journal row under a superseded hash (migration corrected in
    // place, PLAN row 20) records the same migration as applied.
    for (const hash of SUPERSEDED_MIGRATION_HASHES[entry.tag] ?? [])
      knownHashes.set(hash, entry.tag);
  }
  for (const hash of input.existingHashes) {
    const tag = knownHashes.get(hash);
    if (!tag) {
      throw new Error('journal already holds an unknown migration hash; refusing to record');
    }
    const index = input.entries.findIndex((entry) => entry.tag === tag);
    if (index > throughIndex) {
      throw new Error(
        `journal already records ${tag}, newer than ${input.throughTag}; refusing to record backwards`,
      );
    }
  }
  const existing = new Set(input.existingHashes);
  const record: RecordAppliedPlan['record'] = [];
  const requiredTables = new Set<string>();
  for (const entry of input.entries.slice(0, throughIndex + 1)) {
    const sql = input.sqlByTag[entry.tag] as string;
    for (const table of migrationCreatedTables(sql)) requiredTables.add(table);
    const hash = migrationHash(sql);
    const recorded =
      existing.has(hash) ||
      (SUPERSEDED_MIGRATION_HASHES[entry.tag] ?? []).some((old) => existing.has(old));
    if (!recorded) record.push({ tag: entry.tag, hash, when: entry.when });
  }
  return { record, requiredTables: [...requiredTables].sort() };
}

const MIGRATIONS_DIR = path.join(import.meta.dir, '..', '..', 'packages/server/src/db/migrations');

async function recordAppliedThrough(client: Client, throughTag: string): Promise<void> {
  const journal = JSON.parse(
    readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf8'),
  ) as { entries: MigrationJournalEntry[] };
  const sqlByTag: Record<string, string> = {};
  for (const entry of journal.entries) {
    sqlByTag[entry.tag] = readFileSync(path.join(MIGRATIONS_DIR, `${entry.tag}.sql`), 'utf8');
  }
  await client.query('create schema if not exists drizzle');
  await client.query(
    'create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)',
  );
  const existing = await client.query<{ hash: string }>(
    'select hash from drizzle.__drizzle_migrations',
  );
  const plan = planRecordApplied({
    entries: journal.entries,
    sqlByTag,
    throughTag,
    existingHashes: existing.rows.map((row) => row.hash),
  });
  const present = await client.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname in ('app','auth','system','public')",
  );
  const presentTables = new Set(present.rows.map((row) => row.tablename));
  const missing = plan.requiredTables.filter((table) => !presentTables.has(table));
  if (missing.length > 0) {
    throw new Error(
      `schema has not converged: missing tables ${missing.join(', ')}; ` +
        'run db:push (dev) or db:migrate from empty instead of recording',
    );
  }
  for (const entry of plan.record) {
    await client.query(
      'insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)',
      [entry.hash, entry.when],
    );
    console.log(`recorded ${entry.tag} as applied (no DDL executed)`);
  }
  console.log(
    plan.record.length === 0
      ? `journal already records through ${throughTag}; nothing to do`
      : `recorded ${plan.record.length} migration(s) through ${throughTag}; ` +
          'the next db:migrate applies only newer migrations',
  );
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const recordIndex = args.indexOf('--record-applied-through');
  const client = new Client({ connectionString: migratorUrl(process.env) });
  await client.connect();
  try {
    await client.query(migratorLockSql().lock);
    if (recordIndex >= 0) {
      const throughTag = args[recordIndex + 1];
      if (!throughTag) {
        console.error('usage: bun run db:migrate -- --record-applied-through <tag>');
        process.exit(1);
      }
      await recordAppliedThrough(client, throughTag);
      await client.query(migratorLockSql().unlock).catch(() => undefined);
      process.exit(0);
    }
    const entries = parseMigrationJournal(
      readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf8'),
    );
    const sqlByTag = new Map(
      entries.map((entry) => [
        entry.tag,
        readFileSync(path.join(MIGRATIONS_DIR, `${entry.tag}.sql`), 'utf8'),
      ]),
    );
    await client.query('create schema if not exists drizzle');
    await client.query(
      'create table if not exists drizzle.__drizzle_migrations ' +
        '(id serial primary key, hash text not null, created_at bigint)',
    );
    const applied = await client.query<{ hash: string }>(
      'select hash from drizzle.__drizzle_migrations',
    );
    const pending = planMigrations(entries, sqlByTag, new Set(applied.rows.map((row) => row.hash)));
    await assertMigratorRole(client, process.env);
    for (const migration of pending) {
      try {
        await applyMigration(client, migration);
      } catch (error) {
        throw new Error(`migration ${migration.tag} failed: ${String(error)}`);
      }
      console.log(`db:migrate: applied ${migration.tag}`);
    }
    console.log(
      `db:migrate: ${pending.length} applied, ${entries.length - pending.length} already present`,
    );
    await client.query(migratorLockSql().unlock).catch(() => undefined);
  } finally {
    await client.end().catch(() => undefined);
  }
}
