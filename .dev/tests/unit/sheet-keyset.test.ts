import { describe, expect, test } from 'bun:test';
import { fetchAllSheetPages } from '../../../packages/client/src/lib/fetch-all-sheet-pages';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { sheetKeysetPage } from '../../../packages/server/src/sheet-keyset-page';

/**
 * database.md §22: the sheet-workbooks list pages by
 * (updated_at, id) keyset cursor; trashed rows leave the items
 * but still advance the cursor, and the client pages through the
 * whole list so the sheet panel sees every workbook.
 */
const row = (id: number, updatedAt: string) => ({ id, updatedAt: new Date(updatedAt) });

describe('sheet keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = sheetKeysetPage(
      [
        row(9, '2026-12-30T10:00:00.000Z'),
        row(8, '2026-12-30T09:00:00.000Z'),
        row(7, '2026-12-30T08:00:00.000Z'),
      ],
      2,
      new Set(),
    );
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: '8',
    });
  });

  test('trashed rows leave the items and the cursor still advances past them', () => {
    const page = sheetKeysetPage(
      [
        row(9, '2026-12-30T10:00:00.000Z'),
        row(8, '2026-12-30T09:00:00.000Z'),
        row(7, '2026-12-30T08:00:00.000Z'),
      ],
      2,
      new Set([9, 8]),
    );
    expect(page.items).toEqual([]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: '8',
    });
  });

  test('rows sharing an updated_at page by the id tie-break', () => {
    const at = '2026-12-30T10:00:00.000Z';
    const page = sheetKeysetPage([row(9, at), row(8, at), row(7, at)], 2, new Set());
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({ createdAt: at, id: '8' });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = sheetKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1, new Set());
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(sheetKeysetPage([], 100, new Set())).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});

describe('fetchAllSheetPages (§22)', () => {
  test('concatenates every page in order, including an all-trashed empty page', async () => {
    const pages = new Map<string | null, { items: number[]; nextCursor: string | null }>([
      [null, { items: [9, 8], nextCursor: 'c1' }],
      ['c1', { items: [], nextCursor: 'c2' }],
      ['c2', { items: [7], nextCursor: null }],
    ]);
    const items = await fetchAllSheetPages(async (cursor) => pages.get(cursor) as never);
    expect(items).toEqual([9, 8, 7]);
  });

  test('a repeated cursor refuses instead of looping', async () => {
    await expect(
      fetchAllSheetPages(async () => ({ items: [1], nextCursor: 'same' })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
