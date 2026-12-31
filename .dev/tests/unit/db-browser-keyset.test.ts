import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { browserBookmarkKeysetPage } from '../../../packages/server/src/browser/browser-bookmark-keyset-page';
import { browserKeysetPage } from '../../../packages/server/src/browser/browser-keyset-page';
import { decodeBrowserBookmarkCursor } from '../../../packages/server/src/browser/decode-browser-bookmark-cursor';
import { decodeBrowserKeysetCursor } from '../../../packages/server/src/browser/decode-browser-keyset-cursor';
import { encodeBrowserBookmarkCursor } from '../../../packages/server/src/browser/encode-browser-bookmark-cursor';
import {
  browserBookmarks,
  browserDownloads,
  browserHistory,
} from '../../../packages/server/src/db/browser-schema';
import { encodeKeysetCursor } from '../../../packages/server/src/encode-keyset-cursor';
import { tsStructure } from '../../scripts/ts-structure';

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
const structure = (rel: string) => tsStructure(read(rel));
const methodCalls = (rel: string) =>
  [...read(rel).matchAll(/\.(\w+)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map(
    (match) => `${match[1]}(${match[2]!.replace(/\s+/g, ' ').trim()})`,
  );
const parseCreateIndexes = (sql: string) =>
  [...sql.matchAll(/CREATE INDEX (?:IF NOT EXISTS )?"([^"]+)" ON "([^"]+)" USING btree \(([^)]+)\)/g)].map(
    (match) => ({
      name: match[1],
      table: match[2],
      columns: match[3]!.split(',').map((column) => {
        const parsed = /"([^"]+)"\s*(DESC)?/.exec(column.trim());
        return { name: parsed![1], order: parsed![2] ? 'desc' : 'asc' };
      }),
    }),
  );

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
      'packages/server/src/db/migrations/0057_browser-downloads-keyset-index.sql',
    );
    expect(parseCreateIndexes(migration)).toContainEqual({
      name: 'browser_downloads_user_idx',
      table: 'browser_downloads',
      columns: [
        { name: 'user_id', order: 'asc' },
        { name: 'created_at', order: 'asc' },
        { name: 'id', order: 'asc' },
      ],
    });
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(
      journal.entries.find((entry) => entry.tag === '0058_browser-bookmarks-keyset-index'),
    ).toMatchObject({ idx: 58 });
  });

  test('router exposes cursor input and { items, nextCursor } shape', () => {
    const router = structure('packages/server/src/browser/browser-router.ts');
    expect(router.callArgs).toContain(
      'listBrowserHistory(requireDb(), ctx.session.user.id, input ?? { })',
    );
    expect(router.callArgs).toContain(
      'listBrowserDownloads(requireDb(), ctx.session.user.id, input ?? { })',
    );
    const historyMethods = methodCalls('packages/server/src/browser/list-browser-history.ts');
    expect(historyMethods).toContain('limit(limit + 1)');
    expect(historyMethods).toContain(
      'orderBy(desc(browserHistory.lastVisitedAt), desc(browserHistory.id))',
    );
    const downloadMethods = methodCalls('packages/server/src/browser/list-browser-downloads.ts');
    expect(downloadMethods).toContain('limit(limit + 1)');
    expect(downloadMethods).toContain(
      'orderBy(desc(browserDownloads.createdAt), desc(browserDownloads.id))',
    );
  });
});

/**
 * Bookmarks page on `(sort_order, id)` with the directions the
 * list already used — sort_order ascending (explicit order
 * first), id descending (newest first inside one sort_order,
 * where the old created_at-desc tie-break put it). Equal
 * sort_order values (the default 0 included) pin the id
 * tie-break; the walk mirrors the SQL predicate
 * (`sort_order > cursor OR (= AND id < cursor.id)`).
 */
interface BookmarkRow {
  id: number;
  sortOrder: number;
}

const bookmarkRows: BookmarkRow[] = [
  { id: 1, sortOrder: 0 },
  { id: 2, sortOrder: 0 },
  { id: 3, sortOrder: -1 },
  { id: 4, sortOrder: 2 },
  { id: 5, sortOrder: 0 },
  { id: 6, sortOrder: 2 },
  { id: 7, sortOrder: -1 },
].sort((a, b) => a.sortOrder - b.sortOrder || b.id - a.id);

function fetchBookmarkPage(cursor: string | undefined, limit: number) {
  const decoded = decodeBrowserBookmarkCursor(cursor);
  const visible = decoded
    ? bookmarkRows.filter(
        (row) =>
          row.sortOrder > decoded.sortOrder ||
          (row.sortOrder === decoded.sortOrder && row.id < decoded.id),
      )
    : bookmarkRows;
  return browserBookmarkKeysetPage(visible.slice(0, limit + 1), limit);
}

describe('browser bookmarks keyset pagination (§22)', () => {
  test('first page returns lowest sort_order first, newest id inside it', () => {
    const page = fetchBookmarkPage(undefined, 3);
    expect(page.items.map((row) => row.id)).toEqual([7, 3, 5]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('walking pages covers every row once across equal sort_order', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = fetchBookmarkPage(cursor, 3);
      seen.push(...page.items.map((row) => row.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual([7, 3, 5, 2, 1, 6, 4]);
    expect(new Set(seen).size).toBe(bookmarkRows.length);
  });

  test('exact page-size boundary ends with a null cursor', () => {
    const page = fetchBookmarkPage(undefined, bookmarkRows.length);
    expect(page.items).toHaveLength(bookmarkRows.length);
    expect(page.nextCursor).toBeNull();
    const exact = browserBookmarkKeysetPage(bookmarkRows.slice(0, 3), 3);
    expect(exact.items).toHaveLength(3);
    expect(exact.nextCursor).toBeNull();
  });

  test('empty list and cursor at the end return empty + null', () => {
    expect(browserBookmarkKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    const end = encodeBrowserBookmarkCursor({ sortOrder: 2, id: 4 });
    expect(fetchBookmarkPage(end, 3)).toEqual({ items: [], nextCursor: null });
  });

  test('cursor round-trips negative and zero sort_order', () => {
    expect(
      decodeBrowserBookmarkCursor(encodeBrowserBookmarkCursor({ sortOrder: -1, id: 7 })),
    ).toEqual({ sortOrder: -1, id: 7 });
    expect(
      decodeBrowserBookmarkCursor(encodeBrowserBookmarkCursor({ sortOrder: 0, id: 1 })),
    ).toEqual({ sortOrder: 0, id: 1 });
    expect(decodeBrowserBookmarkCursor(undefined)).toBeNull();
  });

  test('malformed cursors fail closed', () => {
    expect(() => decodeBrowserBookmarkCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    const craft = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    expect(() => decodeBrowserBookmarkCursor(craft({ sortOrder: 0, id: 'x' }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeBrowserBookmarkCursor(craft({ sortOrder: 1.5, id: 3 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeBrowserBookmarkCursor(craft({ id: 3 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeBrowserBookmarkCursor(craft({ sortOrder: 0, id: 0 }))).toThrow(
      'Invalid pagination cursor',
    );
  });

  test('bookmarks list is backed by a (user, sort_order, id desc) index', () => {
    const bookmarks = getTableConfig(browserBookmarks).indexes.find(
      (index) => index.config.name === 'browser_bookmarks_user_idx',
    );
    const columns = (bookmarks?.config.columns ?? []) as {
      name: string;
      indexConfig: { order: string };
    }[];
    expect(columns.map((column) => column.name)).toEqual(['user_id', 'sort_order', 'id']);
    expect(columns.map((column) => column.indexConfig.order)).toEqual(['asc', 'asc', 'desc']);
    const migration = read(
      'packages/server/src/db/migrations/0058_browser-bookmarks-keyset-index.sql',
    );
    expect(parseCreateIndexes(migration)).toContainEqual({
      name: 'browser_bookmarks_user_idx',
      table: 'browser_bookmarks',
      columns: [
        { name: 'user_id', order: 'asc' },
        { name: 'sort_order', order: 'asc' },
        { name: 'id', order: 'desc' },
      ],
    });
  });
});
