import { describe, expect, test } from 'bun:test';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { documentKeysetPage } from '../../../packages/server/src/document-keyset-page';

/**
 * database.md §22: the document-state list pages by
 * (updated_at, id) keyset cursor; trashed rows leave the items
 * but still advance the cursor so later pages stay reachable.
 */
const row = (id: number, updatedAt: string) => ({ id, updatedAt: new Date(updatedAt) });

describe('document keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = documentKeysetPage(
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
    const page = documentKeysetPage(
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
    const page = documentKeysetPage([row(9, at), row(8, at), row(7, at)], 2, new Set());
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({ createdAt: at, id: '8' });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = documentKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1, new Set());
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(documentKeysetPage([], 100, new Set())).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});
