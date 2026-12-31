import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { clipboardKeysetPage } from '../../../packages/server/src/clipboard-keyset-page';
import { clipboardItems } from '../../../packages/server/src/db/clipboard-schema';
import { decodeClipboardCursor } from '../../../packages/server/src/decode-clipboard-cursor';
import { encodeClipboardCursor } from '../../../packages/server/src/encode-clipboard-cursor';
import { tsStructure } from '../../scripts/ts-structure';
import { parseSqlStatements } from './sql-statements';

/**
 * database.md §22: keyset pagination on `clipboard.list` —
 * `(pinned, updated_at, id)` desc (pinned-first, re-copy bumps
 * updated_at), `limit + 1` probe, per-page byte bound cutting
 * before the row limit, `{ items, nextCursor }`. The walk
 * mirrors the SQL resume predicate; the same scenarios run
 * against real PostgreSQL in db-wiring-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

interface Row {
  id: number;
  pinned: boolean;
  updatedAt: Date;
  sizeBytes: number;
}

const at = (iso: string) => new Date(iso);
// Pinned ids 1-3 (equal updated_at on 2/3 pins the id tie-break),
// unpinned 4-7 with an equal-timestamp pair on 5/6; pinned row 3
// is older than every unpinned row, so the pinned transition is
// exercised by order, not by time.
const rows: Row[] = [
  { id: 1, pinned: true, updatedAt: at('2026-12-30T08:00:00Z'), sizeBytes: 10 },
  { id: 2, pinned: true, updatedAt: at('2026-12-28T07:00:00Z'), sizeBytes: 10 },
  { id: 3, pinned: true, updatedAt: at('2026-12-28T07:00:00Z'), sizeBytes: 10 },
  { id: 4, pinned: false, updatedAt: at('2026-12-30T09:00:00Z'), sizeBytes: 10 },
  { id: 5, pinned: false, updatedAt: at('2026-12-30T06:00:00Z'), sizeBytes: 10 },
  { id: 6, pinned: false, updatedAt: at('2026-12-30T06:00:00Z'), sizeBytes: 10 },
  { id: 7, pinned: false, updatedAt: at('2026-12-30T05:00:00Z'), sizeBytes: 10 },
].sort(
  (a, b) =>
    Number(b.pinned) - Number(a.pinned) ||
    b.updatedAt.getTime() - a.updatedAt.getTime() ||
    b.id - a.id,
);

function fetchPage(cursor: string | undefined, limit: number, maxBytes = 1_000_000) {
  const decoded = decodeClipboardCursor(cursor);
  const afterTuple = (row: Row) =>
    decoded !== null &&
    (row.updatedAt.getTime() < Date.parse(decoded.updatedAt) ||
      (row.updatedAt.getTime() === Date.parse(decoded.updatedAt) && row.id < decoded.id));
  const visible = decoded
    ? rows.filter((row) =>
        decoded.pinned ? !row.pinned || afterTuple(row) : !row.pinned && afterTuple(row),
      )
    : rows;
  return clipboardKeysetPage(visible.slice(0, limit + 1), limit, (row) => row.sizeBytes, maxBytes);
}

describe('clipboard keyset pagination (§22)', () => {
  test('order is pinned-first, then updated_at desc, id desc', () => {
    expect(rows.map((row) => row.id)).toEqual([1, 3, 2, 4, 6, 5, 7]);
    const page = fetchPage(undefined, 3);
    expect(page.items.map((row) => row.id)).toEqual([1, 3, 2]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('walking pages covers every row once across the pinned transition', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = fetchPage(cursor, 2);
      seen.push(...page.items.map((row) => row.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual([1, 3, 2, 4, 6, 5, 7]);
    expect(new Set(seen).size).toBe(rows.length);
  });

  test('cursor on the last pinned row resumes at the newest unpinned row', () => {
    const cursor = encodeClipboardCursor({
      pinned: true,
      updatedAt: '2026-12-28T07:00:00.000Z',
      id: 2,
    });
    expect(fetchPage(cursor, 2).items.map((row) => row.id)).toEqual([4, 6]);
  });

  test('exact page-size boundary and empty/end pages close with null cursor', () => {
    const page = fetchPage(undefined, rows.length);
    expect(page.items).toHaveLength(rows.length);
    expect(page.nextCursor).toBeNull();
    expect(clipboardKeysetPage([], 3, (row: Row) => row.sizeBytes, 100)).toEqual({
      items: [],
      nextCursor: null,
    });
    const end = encodeClipboardCursor({
      pinned: false,
      updatedAt: '2026-12-30T05:00:00.000Z',
      id: 7,
    });
    expect(fetchPage(end, 3)).toEqual({ items: [], nextCursor: null });
  });

  test('byte cap cuts before the row limit and the cut row resumes next page', () => {
    // 10-byte rows, 25-byte cap: two rows fit, third is deferred.
    const first = fetchPage(undefined, 500, 25);
    expect(first.items.map((row) => row.id)).toEqual([1, 3]);
    expect(first.nextCursor).not.toBeNull();
    const seen = [...first.items.map((row) => row.id)];
    let cursor = first.nextCursor ?? undefined;
    for (let guard = 0; guard < 10 && cursor; guard += 1) {
      const page = fetchPage(cursor, 500, 25);
      seen.push(...page.items.map((row) => row.id));
      cursor = page.nextCursor ?? undefined;
    }
    expect(seen).toEqual([1, 3, 2, 4, 6, 5, 7]);
  });

  test('a single row past the byte cap still rides, walk cannot wedge', () => {
    const big: Row[] = [
      { id: 9, pinned: true, updatedAt: at('2026-12-30T08:00:00Z'), sizeBytes: 999 },
      { id: 8, pinned: false, updatedAt: at('2026-12-30T07:00:00Z'), sizeBytes: 1 },
    ];
    const page = clipboardKeysetPage(big, 500, (row) => row.sizeBytes, 10);
    expect(page.items.map((row) => row.id)).toEqual([9]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('malformed cursors fail closed', () => {
    expect(decodeClipboardCursor(undefined)).toBeNull();
    expect(() => decodeClipboardCursor('not-a-cursor!!')).toThrow('Invalid pagination cursor');
    const bad = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    expect(() =>
      decodeClipboardCursor(bad({ pinned: 'yes', updatedAt: '2026-12-30T08:00:00Z', id: 1 })),
    ).toThrow('Invalid pagination cursor');
    expect(() => decodeClipboardCursor(bad({ pinned: true, updatedAt: 'nope', id: 1 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() =>
      decodeClipboardCursor(bad({ pinned: true, updatedAt: '2026-12-30T08:00:00Z', id: 0 })),
    ).toThrow('Invalid pagination cursor');
    expect(() => decodeClipboardCursor(bad({ pinned: true, id: 1 }))).toThrow(
      'Invalid pagination cursor',
    );
  });

  test('sync client walks every page and stops on a repeated cursor', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchPage(cursor, 3));
    expect(all.map((row) => row.id)).toEqual([1, 3, 2, 4, 6, 5, 7]);
    const stuck = await fetchAllKeysetItems(async () => ({
      items: [1],
      nextCursor: 'same',
    }));
    expect(stuck).toEqual([1, 1]);
  });

  test('list is backed by the (user, pinned, updated_at, id) index, migration 0059', () => {
    const index = getTableConfig(clipboardItems).indexes.find(
      (entry) => entry.config.name === 'clipboard_items_user_idx',
    );
    expect(index?.config.columns.map((column) => (column as { name: string }).name)).toEqual([
      'user_id',
      'pinned',
      'updated_at',
      'id',
    ]);
    const migration = read('packages/server/src/db/migrations/0059_clipboard-keyset-index.sql');
    expect(parseSqlStatements(migration)).toEqual([
      'DROP INDEX IF EXISTS "clipboard_items_user_idx"',
      'CREATE INDEX IF NOT EXISTS "clipboard_items_user_idx" ON "clipboard_items" USING btree ("user_id","pinned" DESC,"updated_at" DESC,"id" DESC)',
    ]);
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries).toContainEqual(
      expect.objectContaining({ idx: 59, tag: '0059_clipboard-keyset-index' }),
    );
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0059_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0058_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });

  test('router exposes cursor input and { items, nextCursor } shape', () => {
    const router = tsStructure(read('packages/server/src/clipboard.ts'));
    expect(router.callArgs).toContain(
      'listClipboardItems(requireDb(), ctx.session.user.id, input ?? { })',
    );
    const list = read('packages/server/src/list-clipboard-items.ts');
    // Parsed query shape, in order: the limit+1 probe and the
    // pinned/updated_at/id descending keyset ordering.
    expect(Array.from(list.matchAll(/\.limit\(([^)]*)\)/g), (match) => match[1])).toEqual([
      'limit + 1',
    ]);
    expect(
      Array.from(list.matchAll(/desc\(clipboardItems\.(\w+)\)/g), (match) => match[1]),
    ).toEqual(['pinned', 'updatedAt', 'id']);
    const sync = tsStructure(read('packages/client/src/components/ClipboardSync.tsx'));
    expect(sync.calls).toContain('fetchAllClipboardItems');
    expect(sync.callArgs).toContain(
      'client.clipboard.list.query({ limit : 500, ...(cursor ? { cursor } : { }) })',
    );
  });
});
