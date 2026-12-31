import { describe, expect, test } from 'bun:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { decodeTupleCursor } from '../../../packages/server/src/decode-tuple-cursor';
import { encodeTupleCursor } from '../../../packages/server/src/encode-tuple-cursor';
import { musicHistoryKeysetPage } from '../../../packages/server/src/music-history-keyset-page';
import { musicHistoryWhere } from '../../../packages/server/src/music-history-where';
import { requireMusicHistoryCursor } from '../../../packages/server/src/require-music-history-cursor';

/**
 * database.md §22 (row 36 remainder): `music.history` pages by a
 * true SQL keyset on (played_at, id) desc — owner, period, search
 * and cursor narrow in SQL before the limit+1 probe, so plays
 * older than any fetch cap stay reachable. Multi-instance routing
 * (row 34) and MCP OAuth grants (row 35) landed on dev earlier;
 * their gates are collab-routing.test.ts / oauth-grants.test.ts.
 */
const row = (id: number, playedAt: string) => ({ id, playedAt: new Date(playedAt) });
const dialect = new PgDialect();

describe('music history keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = musicHistoryKeysetPage(
      [
        row(9, '2026-12-30T10:00:00.000Z'),
        row(8, '2026-12-30T10:00:00.000Z'),
        row(7, '2026-12-30T09:00:00.000Z'),
      ],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeTupleCursor(page.nextCursor as string)).toEqual({
      key: '2026-12-30T10:00:00.000Z',
      id: '00000000000000000008',
    });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = musicHistoryKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
    expect(musicHistoryKeysetPage([], 50)).toEqual({ items: [], nextCursor: null });
  });

  test('paging through every page returns each play exactly once, in order', async () => {
    const all = [
      row(9, '2026-12-30T10:00:00.000Z'),
      row(8, '2026-12-30T10:00:00.000Z'),
      row(7, '2026-12-30T09:00:00.000Z'),
      row(6, '2026-12-30T08:00:00.000Z'),
      row(5, '2026-12-30T07:00:00.000Z'),
    ];
    const fetched = await fetchAllKeysetPages(async (cursor) => {
      const after = requireMusicHistoryCursor(cursor);
      const remaining = after
        ? all.filter(
            (item) =>
              item.playedAt < after.playedAt ||
              (item.playedAt.getTime() === after.playedAt.getTime() && item.id < after.id),
          )
        : all;
      return musicHistoryKeysetPage(remaining.slice(0, 3), 2);
    });
    expect(fetched.map((item) => item.id)).toEqual([9, 8, 7, 6, 5]);
  });

  test('malformed cursors refuse BAD_REQUEST instead of restarting', () => {
    expect(requireMusicHistoryCursor(undefined)).toBeNull();
    expect(
      requireMusicHistoryCursor(
        encodeTupleCursor({ key: '2026-12-30T10:00:00.000Z', id: '00000000000000000008' }),
      ),
    ).toEqual({ playedAt: new Date('2026-12-30T10:00:00.000Z'), id: 8 });
    for (const bad of [
      'not-a-cursor',
      encodeTupleCursor({ key: 'not-a-date', id: '8' }),
      encodeTupleCursor({ key: '2026-12-30T10:00:00.000Z', id: 'eight' }),
      encodeTupleCursor({ key: '2026-12-30T10:00:00.000Z', id: '0' }),
      encodeTupleCursor({ key: '2026-12-30T10:00:00.000Z', id: '-3' }),
    ]) {
      expect(() => requireMusicHistoryCursor(bad)).toThrow('Invalid pagination cursor');
    }
  });
});

describe('music history SQL filter (§22)', () => {
  test('owner, period, folded search words and cursor tuple all narrow in SQL', () => {
    const now = Date.parse('2026-12-30T12:00:00.000Z');
    const where = musicHistoryWhere({
      userId: 'user-1',
      query: 'Dvořák 100%',
      period: '7d',
      now,
      cursor: { playedAt: new Date('2026-12-30T10:00:00.000Z'), id: 8 },
    });
    const { sql, params } = dialect.sqlToQuery(where as never);
    expect(sql).toContain('"app"."music_history"."user_id" = $1');
    expect(sql).toContain('"app"."music_history"."played_at" >=');
    expect(sql).toContain('"app"."music_history"."played_at" <=');
    expect(sql).toContain('translate(lower(concat_ws');
    expect(sql).toContain("escape '\\'");
    expect(sql).toContain('"app"."music_history"."played_at" <');
    expect(sql).toContain('"app"."music_history"."id" <');
    // Query words fold diacritics and escape LIKE wildcards.
    expect(params).toContain('%dvorak%');
    expect(params).toContain('%100\\%%');
    expect(params).toContain('user-1');
    expect(params).toContain(8);
  });

  test('all-time unsearched first page is owner scope only', () => {
    const where = musicHistoryWhere({
      userId: 'user-1',
      query: '  ',
      period: 'all',
      now: Date.now(),
      cursor: null,
    });
    const { sql, params } = dialect.sqlToQuery(where as never);
    expect(sql).toBe('"app"."music_history"."user_id" = $1');
    expect(params).toEqual(['user-1']);
  });
});
