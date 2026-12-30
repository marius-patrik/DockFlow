import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DB_PUSH_CHAT_SEQ_BACKFILL_SQL,
  DB_PUSH_PRE_PUSH_EXTENSION_SQL,
  dbPushRefusal,
  isLocalDbHost,
} from '../../scripts/db-push';

// TODO row 121 (#337): db:push is local-dev only; production uses
// reviewed generate+migrate. The guard must refuse before drizzle-kit
// runs, and package.json must route db:push through it.
describe('db:push production guard (row 121)', () => {
  test('refuses NODE_ENV=production and DOCKFLOW_ENV=production', () => {
    expect(dbPushRefusal({ NODE_ENV: 'production' })).toContain('db:push refused');
    expect(dbPushRefusal({ DOCKFLOW_ENV: 'production' })).toContain('db:migrate');
  });

  test('allows dev/test/unset envs', () => {
    expect(dbPushRefusal({})).toBeNull();
    expect(dbPushRefusal({ NODE_ENV: 'development' })).toBeNull();
    expect(dbPushRefusal({ NODE_ENV: 'test', DOCKFLOW_ENV: 'staging' })).toBeNull();
  });

  test('pre-push DDL creates pg_trgm for the gin_trgm_ops search index', () => {
    // Fresh-database push creates search_chunks_title_trgm_gin_idx
    // from the schema; the operator class exists only once pg_trgm
    // is installed, so db:push creates it before drizzle-kit runs
    // (migration 0025 does the same on the migrate path).
    expect(DB_PUSH_PRE_PUSH_EXTENSION_SQL).toBe('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  });

  test('refuses non-loopback targets, allows local and explicit override', () => {
    expect(
      dbPushRefusal({ DATABASE_URL: 'postgres://dockflow:x@db.example.com:5432/dockflow' }),
    ).toContain('not local');
    expect(
      dbPushRefusal({
        MIGRATION_DATABASE_URL: 'postgres://dockflow:x@100.64.0.5:5432/dockflow',
        DATABASE_URL: 'postgres://dockflow:x@127.0.0.1:5432/dockflow',
      }),
    ).toContain('100.64.0.5');
    for (const url of [
      'postgres://dockflow:x@127.0.0.1:5432/dockflow',
      'postgres://dockflow:x@localhost:5432/dockflow',
      'postgres://dockflow:x@[::1]:5432/dockflow',
      'postgres://dockflow:x@dev.localhost:5432/dockflow',
    ]) {
      expect(dbPushRefusal({ DATABASE_URL: url }), url).toBeNull();
    }
    expect(
      dbPushRefusal({
        DATABASE_URL: 'postgres://dockflow:x@db.example.com:5432/dockflow',
        DOCKFLOW_DB_PUSH_ALLOW_REMOTE: '1',
      }),
    ).toBeNull();
    expect(dbPushRefusal({ DATABASE_URL: 'not a url' })).toContain('not parseable');
    expect(isLocalDbHost('127.5.0.9')).toBe(true);
    expect(isLocalDbHost('192.168.1.10')).toBe(false);
  });

  test('pre-push chat seq backfill fills only NULL seqs gapless', () => {
    expect(DB_PUSH_CHAT_SEQ_BACKFILL_SQL).toContain('WHERE m.seq IS NULL');
    expect(DB_PUSH_CHAT_SEQ_BACKFILL_SQL).toContain('row_number() OVER');
    expect(DB_PUSH_CHAT_SEQ_BACKFILL_SQL).toContain('SET seq = legacy.base + legacy.rn');
  });

  test('package.json routes db:push through the guard', () => {
    const pkg = JSON.parse(
      readFileSync(path.join(import.meta.dir, '../../../package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    expect(pkg.scripts['db:push']).toBe('bun run .dev/scripts/db-push.ts');
    expect(pkg.scripts['db:migrate']).toBe('bun run .dev/scripts/db-migrate.ts');
  });
});
