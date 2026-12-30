import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { analyzeMigrationSql } from '../../scripts/analyze-migration-sql';
import { hasContractMarker } from '../../scripts/has-contract-marker';
import { migrationGateFailures } from '../../scripts/migration-gate-failures';
import { parseSqlStatements } from './sql-statements';

/**
 * Row 121 / issue #337: production migrations. Every pgTable in
 * packages/server/src/db must be created by a checked-in migration in packages/server/src/db/migrations/, so a
 * schema change without `bun run db:generate` fails here instead of
 * silently relying on db:push in production.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

function schemaTables(): string[] {
  const names = new Set<string>();
  const files = [
    ...readdirSync(path.join(root, 'packages/server/src/db'))
      .filter((f) => f.endsWith('schema.ts'))
      .map((f) => path.join(root, 'packages/server/src/db', f)),
    ...readdirSync(path.join(root, 'packages/server/src/db/tables'))
      .filter((f) => f.endsWith('.ts'))
      .map((f) => path.join(root, 'packages/server/src/db/tables', f)),
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(
      /(?:pgTable|(?:app|auth|system)Schema\s*\.\s*table)\(\s*'([a-z0-9_]+)'/g,
    ))
      names.add(m[1]!);
  }
  return [...names].sort();
}

function migrationSql(): string {
  return readdirSync(path.join(root, 'packages/server/src/db/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(path.join(root, 'packages/server/src/db/migrations', f), 'utf8'))
    .join('\n');
}

describe('db migrations', () => {
  test('every schema table is created by a checked-in migration', () => {
    const sql = migrationSql();
    const missing = schemaTables().filter((t) => !sql.includes(`CREATE TABLE "${t}"`));
    expect(missing).toEqual([]);
  });

  test('journal entries match migration files', () => {
    const journal = JSON.parse(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: { tag: string }[] };
    const files = readdirSync(path.join(root, 'packages/server/src/db/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .map((f) => f.replace(/\.sql$/, ''))
      .sort();
    expect(journal.entries.map((e) => e.tag).sort()).toEqual(files);
  });
});

import { migrationCreatedTables } from '../../scripts/migration-created-tables';
import { migrationHash } from '../../scripts/migration-hash';
import { migratorChildEnv } from '../../scripts/migrator-child-env';
import { planRecordApplied } from '../../scripts/plan-record-applied';

describe('expand-contract migration safety (#337)', () => {
  test('additive expand migration passes the gate', () => {
    const sql = [
      'ALTER TABLE "music_tracks" ADD COLUMN "blob_sha" text;--> statement-breakpoint',
      'CREATE INDEX "music_tracks_blob_idx" ON "music_tracks" USING btree ("blob_sha");',
    ].join('\n');
    expect(migrationGateFailures(sql)).toEqual([]);
    // The plain index build is surfaced for lock review, not blocking.
    expect(analyzeMigrationSql(sql).map((finding) => finding.kind)).toEqual([
      'create-index-nonconcurrent',
    ]);
  });

  test('contract hazards block without their marker and pass with it', () => {
    const hazards = [
      'ALTER TABLE "music_tracks" DROP COLUMN "location";',
      'DROP TABLE "old_thing";',
      'ALTER TABLE "music_tracks" RENAME COLUMN "location" TO "path";',
      'ALTER TABLE "music_tracks" ADD COLUMN "blob_sha" text NOT NULL;',
      'ALTER TABLE "music_tracks" ALTER COLUMN "blob_sha" SET NOT NULL;',
      'ALTER TABLE "music_tracks" ALTER COLUMN "size_bytes" SET DATA TYPE integer;',
    ];
    for (const sql of hazards) {
      expect(migrationGateFailures(sql).length, sql).toBe(1);
      const marked = `-- contract: previous release no longer reads the old shape\n${sql}`;
      expect(hasContractMarker(marked)).toBe(true);
      expect(migrationGateFailures(marked)).toEqual([]);
    }
  });

  test('nullable/defaulted column adds are expand-safe', () => {
    expect(
      migrationGateFailures('ALTER TABLE "t" ADD COLUMN "v" integer NOT NULL DEFAULT 1;'),
    ).toEqual([]);
    expect(migrationGateFailures('ALTER TABLE "t" ADD COLUMN "v" text;')).toEqual([]);
  });

  test('checked-in migrations from 0014 pass the gate', () => {
    const dir = path.join(root, 'packages/server/src/db/migrations');
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql'))) {
      const idx = Number.parseInt(file.slice(0, 4), 10);
      if (idx < 14) continue;
      expect(migrationGateFailures(readFileSync(path.join(dir, file), 'utf8'), idx), file).toEqual(
        [],
      );
    }
  });

  test('drop+add on one table is flagged as a rename suspect', () => {
    const sql = [
      'ALTER TABLE "music_tracks" DROP COLUMN "location";--> statement-breakpoint',
      'ALTER TABLE "music_tracks" ADD COLUMN "path" text;',
    ].join('\n');
    const kinds = analyzeMigrationSql(sql).map((finding) => finding.kind);
    expect(kinds).toContain('rename-suspect');
    expect(migrationGateFailures(sql).map((finding) => finding.kind)).toContain('rename-suspect');
    // Hand-written rename + contract marker is the sanctioned path.
    const renamed =
      '-- contract: hand-written rename, previous release reads neither name\n' +
      'ALTER TABLE "music_tracks" RENAME COLUMN "location" TO "path";';
    expect(migrationGateFailures(renamed)).toEqual([]);
    // Drop on one table + add on another is not a rename suspect.
    const unrelated = [
      'ALTER TABLE "music_tracks" DROP COLUMN "location";--> statement-breakpoint',
      'ALTER TABLE "video_items" ADD COLUMN "path" text;',
    ].join('\n');
    expect(analyzeMigrationSql(unrelated).map((finding) => finding.kind)).toEqual(['drop-column']);
  });

  test('seed INSERTs in migrations from 0036 need the data-migration marker', () => {
    const seed = 'INSERT INTO "reference_data" ("id", "name") VALUES (1, \'x\');';
    expect(migrationGateFailures(seed, 36).map((finding) => finding.kind)).toEqual(['data-insert']);
    const backfill = `-- data-migration: backfill personal workspaces for existing users\n${seed}`;
    expect(migrationGateFailures(backfill, 36)).toEqual([]);
    // Pre-rule migrations are already applied everywhere; review only.
    expect(migrationGateFailures(seed, 35)).toEqual([]);
  });

  test('0037 backfills legacy seqs before SET NOT NULL via a validated check', () => {
    const sql = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0037_chat-seq-not-null.sql'),
      'utf8',
    );
    const statements = parseSqlStatements(sql);
    const at = (needle: string) => statements.findIndex((statement) => statement.includes(needle));
    const backfillAt = at('WHERE m.seq IS NULL');
    const notValidAt = at('ADD CONSTRAINT "chat_messages_seq_not_null"');
    const validateAt = at('VALIDATE CONSTRAINT "chat_messages_seq_not_null"');
    const setNotNullAt = at('ALTER COLUMN "seq" SET NOT NULL');
    expect(backfillAt).toBeGreaterThanOrEqual(0);
    expect(notValidAt).toBeGreaterThan(backfillAt);
    expect(validateAt).toBeGreaterThan(notValidAt);
    expect(setNotNullAt).toBeGreaterThan(validateAt);
    expect(migrationGateFailures(sql, 37)).toEqual([]);
  });
});

describe('production migrator contract (#337)', () => {
  test('child session carries lock_timeout and row_security=off', () => {
    expect(migratorChildEnv({}).PGOPTIONS).toBe('-c lock_timeout=5000 -c row_security=off');
    expect(migratorChildEnv({ PGOPTIONS: '-c search_path=public' }).PGOPTIONS).toBe(
      '-c search_path=public -c lock_timeout=5000 -c row_security=off',
    );
  });

  const entries = [
    { idx: 0, when: 100, tag: '0000_baseline' },
    { idx: 1, when: 200, tag: '0001_next' },
    { idx: 2, when: 300, tag: '0002_later' },
  ];
  const sqlByTag = {
    '0000_baseline': 'CREATE TABLE "user" ("id" text);',
    '0001_next': 'CREATE TABLE "nodes" ("id" uuid);',
    '0002_later': 'ALTER TABLE "nodes" ADD COLUMN "name" text;',
  };

  test('record-applied plan lists journal rows and required tables', () => {
    const plan = planRecordApplied({
      entries,
      sqlByTag,
      throughTag: '0001_next',
      existingHashes: [],
    });
    expect(plan.record.map((entry) => entry.tag)).toEqual(['0000_baseline', '0001_next']);
    expect(plan.record[0]?.hash).toBe(migrationHash(sqlByTag['0000_baseline']));
    expect(plan.requiredTables).toEqual(['nodes', 'user']);
    expect(migrationCreatedTables(sqlByTag['0002_later'])).toEqual([]);
  });

  test('already-recorded migrations are skipped, unknown/newer refuse', () => {
    const plan = planRecordApplied({
      entries,
      sqlByTag,
      throughTag: '0001_next',
      existingHashes: [migrationHash(sqlByTag['0000_baseline'])],
    });
    expect(plan.record.map((entry) => entry.tag)).toEqual(['0001_next']);
    expect(() =>
      planRecordApplied({
        entries,
        sqlByTag,
        throughTag: '0001_next',
        existingHashes: ['deadbeef'],
      }),
    ).toThrow('unknown migration hash');
    expect(() =>
      planRecordApplied({
        entries,
        sqlByTag,
        throughTag: '0000_baseline',
        existingHashes: [migrationHash(sqlByTag['0001_next'])],
      }),
    ).toThrow('newer than');
    expect(() =>
      planRecordApplied({ entries, sqlByTag, throughTag: '9999_nope', existingHashes: [] }),
    ).toThrow('unknown migration tag');
  });
});
