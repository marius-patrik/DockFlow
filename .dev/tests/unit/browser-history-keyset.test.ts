import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { browserHistoryKeysetPage } from '../../../packages/server/src/browser-history-keyset-page';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';

/**
 * database.md §22: the browser history list pages by
 * (last_visited_at, id) keyset cursor; the panel pages through
 * the whole history instead of stopping at the first page.
 */
const row = (id: number, lastVisitedAt: string) => ({ id, lastVisitedAt: new Date(lastVisitedAt) });

describe('browser history keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = browserHistoryKeysetPage(
      [
        row(9, '2026-12-30T10:00:00.000Z'),
        row(8, '2026-12-30T09:00:00.000Z'),
        row(7, '2026-12-30T08:00:00.000Z'),
      ],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: '8',
    });
  });

  test('rows sharing a last_visited_at page by the id tie-break', () => {
    const at = '2026-12-30T10:00:00.000Z';
    const page = browserHistoryKeysetPage([row(9, at), row(8, at), row(7, at)], 2);
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({ createdAt: at, id: '8' });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = browserHistoryKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(browserHistoryKeysetPage([], 200)).toEqual({ items: [], nextCursor: null });
  });

  test('paging through every page returns each entry exactly once, in order', async () => {
    const all = [
      row(9, '2026-12-30T10:00:00.000Z'),
      row(8, '2026-12-30T10:00:00.000Z'),
      row(7, '2026-12-30T09:00:00.000Z'),
      row(6, '2026-12-30T08:00:00.000Z'),
      row(5, '2026-12-30T07:00:00.000Z'),
    ];
    const fetched = await fetchAllKeysetPages(async (cursor) => {
      const after = cursor ? decodeKeysetCursor(cursor) : null;
      const remaining = after
        ? all.filter(
            (item) =>
              item.lastVisitedAt.toISOString() < after.createdAt ||
              (item.lastVisitedAt.toISOString() === after.createdAt && item.id < Number(after.id)),
          )
        : all;
      return browserHistoryKeysetPage(remaining.slice(0, 3), 2);
    });
    expect(fetched.map((item) => item.id)).toEqual([9, 8, 7, 6, 5]);
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});
