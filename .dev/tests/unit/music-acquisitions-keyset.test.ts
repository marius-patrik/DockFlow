import { describe, expect, test } from 'bun:test';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { musicAcquisitionsKeysetPage } from '../../../packages/server/src/music-acquisitions-keyset-page';

/**
 * database.md §22: the music acquisitions list pages by
 * (created_at, id) keyset cursor instead of a fixed 50-row cap,
 * so every acquisition stays reachable and a new acquisition
 * landing mid-page cannot shift or duplicate rows.
 */
const row = (id: number, createdAt: string) => ({ id, createdAt: new Date(createdAt) });

describe('music acquisitions keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = musicAcquisitionsKeysetPage(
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

  test('rows sharing a created_at page by the id tie-break', () => {
    const at = '2026-12-30T10:00:00.000Z';
    const page = musicAcquisitionsKeysetPage([row(9, at), row(8, at), row(7, at)], 2);
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({ createdAt: at, id: '8' });
  });

  test('walking pages by cursor visits every row exactly once, in order', () => {
    const all = [
      row(5, '2026-12-30T10:00:00.000Z'),
      row(4, '2026-12-30T10:00:00.000Z'),
      row(3, '2026-12-30T09:00:00.000Z'),
      row(2, '2026-12-30T08:00:00.000Z'),
      row(1, '2026-12-30T07:00:00.000Z'),
    ];
    const seen: number[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const after: { createdAt: string; id: string } | null = cursor
        ? decodeKeysetCursor(cursor)
        : null;
      const remaining: typeof all = after
        ? all.filter(
            (entry) =>
              entry.createdAt.toISOString() < after.createdAt ||
              (entry.createdAt.toISOString() === after.createdAt && entry.id < Number(after.id)),
          )
        : all;
      const page: { items: typeof all; nextCursor: string | null } = musicAcquisitionsKeysetPage(
        remaining.slice(0, 3),
        2,
      );
      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
      if (cursor === null) break;
    }
    expect(seen).toEqual([5, 4, 3, 2, 1]);
    expect(cursor).toBeNull();
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = musicAcquisitionsKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(musicAcquisitionsKeysetPage([], 50)).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});
