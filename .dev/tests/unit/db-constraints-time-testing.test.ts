import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  MUSIC_TRACK_SOURCES,
  musicTracks,
} from '../../../packages/server/src/db/tables/music-tracks';
import { auditDbSources } from '../../scripts/db-audit';
import { factorySuffix } from '../../scripts/factory-suffix';
import { makeSearchChunk } from '../../scripts/make-search-chunk';
import { makeTrack } from '../../scripts/make-track';
import { makeUser } from '../../scripts/make-user';
import { makeWorkspace } from '../../scripts/make-workspace';
import { withRollback } from '../../scripts/with-rollback';

/**
 * PLAN rows 10/13/15 (database.md §14/§13/§20): the last
 * status/kind/source CHECK, the lookup/EXCLUDE/wall-clock model
 * gates, deterministic timestamp ordering, and the DB-test
 * factories. Live-Postgres halves are db-testing-smoke.ts,
 * db-migration-replay-smoke.ts, db-wiring-smoke.ts and
 * workspace-rls-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');

function audit(src: string): string[] {
  return auditDbSources([{ file: 'synthetic-schema.ts', src }], [], []).errors;
}

describe('music_tracks.source CHECK (§14)', () => {
  test('schema carries the closed provenance set', () => {
    const check = getTableConfig(musicTracks).checks.find((c) => c.name === 'music_tracks_source');
    expect(check).toBeDefined();
    expect([...MUSIC_TRACK_SOURCES].sort() as string[]).toEqual(
      [
        'backup-restore',
        'catalogue',
        'client-device',
        'creation',
        'http',
        'magnet',
        'scan',
        'shared',
        'ssh-host',
        'upload',
        'workspace',
        'youtube',
      ].sort(),
    );
  });

  test('migration 0030 normalizes legacy values then adds the CHECK', () => {
    const sql = readFileSync(
      path.join(root, 'packages/server/src/db/migrations/0030_music-track-source-check.sql'),
      'utf8',
    );
    // Parsed statements: normalize first, then the CHECK, each over
    // exactly the closed provenance set in registry order.
    const statements = sql
      .split('--> statement-breakpoint')
      .map((chunk) =>
        chunk
          .split('\n')
          .filter((line) => !line.startsWith('--'))
          .join('\n')
          .trim(),
      )
      .filter((statement) => statement.length > 0);
    expect(statements).toHaveLength(2);
    const quotedSources = (statement: string) =>
      [...statement.matchAll(/'([a-z-]+)'/g)].map((match) => match[1]);
    expect(statements[0]?.startsWith('UPDATE "music_tracks"')).toBe(true);
    expect(quotedSources(statements[0] ?? '')).toEqual(['catalogue', ...MUSIC_TRACK_SOURCES]);
    expect(
      statements[1]?.startsWith(
        'ALTER TABLE "music_tracks" ADD CONSTRAINT "music_tracks_source" CHECK',
      ),
    ).toBe(true);
    expect(quotedSources(statements[1] ?? '')).toEqual([...MUSIC_TRACK_SOURCES]);
  });
});

describe('lookup / EXCLUDE / wall-clock model gates (§14/§13)', () => {
  test('PG enums are refused; frozen sets stay text + CHECK', () => {
    const errors = audit(
      `export const mood = pgEnum('mood', ['a', 'b']);\n` +
        `export const things = pgTable('things', { id: uuid('id').primaryKey(), workspaceId: workspaceIdColumn() }, (t) => [index('things_ws_idx').on(t.workspaceId)]);`,
    );
    expect(errors.some((e) => e.includes('PG enum forbidden'))).toBe(true);
  });

  test('range/booking shape without EXCLUDE is refused, with EXCLUDE passes', () => {
    const base =
      `export const bookings = pgTable('bookings', { id: uuid('id').primaryKey(), ` +
      `workspaceId: workspaceIdColumn(), startsAt: timestamp('starts_at', { withTimezone: true }), ` +
      `endsAt: timestamp('ends_at', { withTimezone: true }) }, (t) => [index('bookings_ws_idx').on(t.workspaceId)%s]);`;
    expect(audit(base.replace('%s', '')).some((e) => e.includes('EXCLUDE'))).toBe(true);
    const withExclude = base.replace(
      '%s',
      `, check('bookings_no_overlap_exclude', sql\`exclude using gist (workspace_id with =, tstzrange(starts_at, ends_at) with &&)\`)`,
    );
    expect(audit(withExclude).some((e) => e.includes('EXCLUDE'))).toBe(false);
  });

  test('wall-clock table without a zone column is refused, with one passes', () => {
    const base =
      `export const reminders = pgTable('reminders', { id: uuid('id').primaryKey(), ` +
      `workspaceId: workspaceIdColumn(), remindAt: timestamp('remind_at', { withTimezone: false })%s }, ` +
      `(t) => [index('reminders_ws_idx').on(t.workspaceId)]);`;
    expect(audit(base.replace('%s', '')).some((e) => e.includes('zone-name'))).toBe(true);
    expect(
      audit(base.replace('%s', `, zone: text('time_zone').notNull()`)).some((e) =>
        e.includes('zone-name'),
      ),
    ).toBe(false);
  });
});

describe('timestamp ordering tie-breaks (§13)', () => {
  test('every server timestamp orderBy carries a deterministic tie-break', () => {
    const offenders: string[] = [];
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walk(full);
        return entry.name.endsWith('.ts') ? [full] : [];
      });
    for (const file of walk(path.join(root, 'packages/server/src'))) {
      const src = readFileSync(file, 'utf8');
      for (const match of src.matchAll(/\.orderBy\(([^;]*?)\)\s*[.;\n]/g)) {
        const args = match[1] ?? '';
        if (!/\w+At\b/.test(args)) continue;
        const keys = args.split(',').filter((part) => part.trim().length > 0);
        // A timestamp key must not be the final key unless a seq/id/
        // unique key already precedes it (page, seq, sortOrder…).
        const last = keys[keys.length - 1] ?? '';
        if (/\w+At\)?$/.test(last.trim()) && !/(seq|sortOrder|page)/.test(args)) {
          offenders.push(`${path.relative(root, file)}: orderBy(${args.trim()})`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('DB test factories (§20)', () => {
  test('builders mint unique natural keys per call', () => {
    const users = [makeUser(), makeUser(), makeUser()];
    expect(new Set(users.map((u) => u.id)).size).toBe(3);
    expect(new Set(users.map((u) => u.email)).size).toBe(3);
    const workspaces = [makeWorkspace('u1'), makeWorkspace('u1')];
    expect(workspaces[0]?.slug).not.toBe(workspaces[1]?.slug);
    expect(makeTrack('u1', 'w1').source).toBe('catalogue');
    expect(makeSearchChunk('u1', 'w1', 'term', 'node-1').body).toContain('term');
    expect(factorySuffix('x')).not.toBe(factorySuffix('x'));
  });

  test('withRollback swallows only its own rollback signal', async () => {
    const db = {
      transaction: async (fn: (tx: string) => Promise<void>) => fn('tx'),
    };
    await withRollback(db, async (tx) => {
      expect(tx).toBe('tx');
    });
    await expect(
      withRollback(db, async () => {
        throw new Error('real failure');
      }),
    ).rejects.toThrow('real failure');
  });
});
