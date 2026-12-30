import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { browserDownloads, browserHistory } from '../../../packages/client/src/db/browser-schema';
import { browserKeysetPage } from '../../../packages/server/src/browser/browser-keyset-page';
import { decodeBrowserKeysetCursor } from '../../../packages/server/src/browser/decode-browser-keyset-cursor';
import { encodeKeysetCursor } from '../../../packages/server/src/encode-keyset-cursor';

/**
 * database.md §22: keyset pagination on the browser history and
 * downloads list APIs — `(sort_key, id)` desc, `limit + 1` probe,
 * `{ items, nextCursor }`. The walk below mirrors the SQL
 * predicate (`sort_key < cursor OR (= AND id < cursor.id)`)
 * over rows sorted exactly as the queries order them; the same
 * scenarios run against real PostgreSQL in db-wiring-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

interface Row {
  id: number;
  at: Date;
}

const at = (iso: string) => new Date(iso);
// Equal timestamps on ids 3/4 and 6/7 pin the id tie-break.
const rows: Row[] = [
  { id: 1, at: at('2026-12-30T08:00:00Z') },
  { id: 2, at: at('2026-12-30T07:00:00Z') },
  { id: 3, at: at('2026-12-30T06:00:00Z') },
  { id: 4, at: at('2026-12-30T06:00:00Z') },
  { id: 5, at: at('2026-12-30T05:00:00Z') },
  { id: 6, at: at('2026-12-30T04:00:00Z') },
  { id: 7, at: at('2026-12-30T04:00:00Z') },
].sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id);

function fetchPage(cursor: string | undefined, limit: number) {
  const decoded = decodeBrowserKeysetCursor(cursor);
  const visible = decoded
    ? rows.filter(
        (row) =>
          row.at.getTime() < decoded.sortKey.getTime() ||
          (row.at.getTime() === decoded.sortKey.getTime() && row.id < decoded.id),
      )
    : rows;
  return browserKeysetPage(visible.slice(0, limit + 1), limit, (row) => row.at);
}

describe('browser keyset pagination (§22)', () => {
  test('first page returns newest rows and a cursor', () => {
    const page = fetchPage(undefined, 3);
    expect(page.items.map((row) => row.id)).toEqual([1, 2, 4]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('walking pages covers every row once, in stable order', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = fetchPage(cursor, 3);
      seen.push(...page.items.map((row) => row.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual([1, 2, 4, 3, 5, 7, 6]);
    expect(new Set(seen).size).toBe(rows.length);
  });

  test('exact page-size boundary ends with a null cursor', () => {
    const page = fetchPage(undefined, rows.length);
    expect(page.items).toHaveLength(rows.length);
    expect(page.nextCursor).toBeNull();
    const exact = browserKeysetPage(rows.slice(0, 3), 3, (row) => row.at);
    expect(exact.items).toHaveLength(3);
    expect(exact.nextCursor).toBeNull();
  });

  test('empty list and cursor at the end return empty + null', () => {
    expect(browserKeysetPage([], 3, (row: Row) => row.at)).toEqual({
      items: [],
      nextCursor: null,
    });
    const end = encodeKeysetCursor({ createdAt: rows[rows.length - 1]!.at.toISOString(), id: '6' });
    expect(fetchPage(end, 3)).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors fail closed', () => {
    expect(() => decodeBrowserKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    const badId = encodeKeysetCursor({ createdAt: '2026-12-30T06:00:00Z', id: 'x' });
    expect(() => decodeBrowserKeysetCursor(badId)).toThrow('Invalid pagination cursor');
    expect(decodeBrowserKeysetCursor(undefined)).toBeNull();
  });

  test('both lists are backed by (user, sort_key, id) indexes', () => {
    const history = getTableConfig(browserHistory).indexes.find(
      (index) => index.config.name === 'browser_history_user_idx',
    );
    expect(history?.config.columns.map((column) => (column as { name: string }).name)).toEqual([
      'user_id',
      'last_visited_at',
      'id',
    ]);
    const downloads = getTableConfig(browserDownloads).indexes.find(
      (index) => index.config.name === 'browser_downloads_user_idx',
    );
    expect(downloads?.config.columns.map((column) => (column as { name: string }).name)).toEqual([
      'user_id',
      'created_at',
      'id',
    ]);
    const migration = read(
      'packages/server/src/db/migrations/0039_browser-downloads-keyset-index.sql',
    );
    expect(migration).toContain(
      'CREATE INDEX "browser_downloads_user_idx" ON "browser_downloads" USING btree ("user_id","created_at","id")',
    );
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.at(-1)).toMatchObject({
      idx: 39,
      tag: '0039_browser-downloads-keyset-index',
    });
  });

  test('router exposes cursor input and { items, nextCursor } shape', () => {
    const router = read('packages/server/src/browser/browser-router.ts');
    expect(router).toContain('listBrowserHistory(requireDb(), ctx.session.user.id, input ?? {})');
    expect(router).toContain('listBrowserDownloads(requireDb(), ctx.session.user.id, input ?? {})');
    const history = read('packages/server/src/browser/list-browser-history.ts');
    expect(history).toContain('.limit(limit + 1)');
    expect(history).toContain('desc(browserHistory.lastVisitedAt), desc(browserHistory.id)');
    const downloads = read('packages/server/src/browser/list-browser-downloads.ts');
    expect(downloads).toContain('.limit(limit + 1)');
    expect(downloads).toContain('desc(browserDownloads.createdAt), desc(browserDownloads.id)');
  });
});
