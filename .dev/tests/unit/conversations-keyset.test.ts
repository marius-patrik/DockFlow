import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { conversationsKeysetPage } from '../../../packages/server/src/agent/conversations-keyset-page';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';

/**
 * database.md §22: conversations list pages by (updated_at, id)
 * keyset cursor; the client pages through the whole list so the
 * sidebar, launchpad and omnibar search see every conversation.
 */
const row = (id: number, updatedAt: string) => ({ id, updatedAt: new Date(updatedAt) });

describe('conversations keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = conversationsKeysetPage(
      [
        row(9, '2026-12-30T10:00:00.000Z'),
        row(8, '2026-12-30T09:00:00.000Z'),
        row(7, '2026-12-30T08:00:00.000Z'),
      ],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual([9, 8]);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: '8',
    });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = conversationsKeysetPage([row(9, '2026-12-30T10:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual([9]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(conversationsKeysetPage([], 200)).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});

describe('fetchAllKeysetPages (§22)', () => {
  test('concatenates every page in order until the cursor ends', async () => {
    const pages = new Map<string | null, { items: number[]; nextCursor: string | null }>([
      [null, { items: [9, 8], nextCursor: 'c1' }],
      ['c1', { items: [7], nextCursor: null }],
    ]);
    const items = await fetchAllKeysetPages(async (cursor) => pages.get(cursor) as never);
    expect(items).toEqual([9, 8, 7]);
  });

  test('a repeated cursor refuses instead of looping', async () => {
    await expect(
      fetchAllKeysetPages(async () => ({ items: [1], nextCursor: 'same' })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });

  test('an empty page with a live cursor refuses instead of looping', async () => {
    await expect(
      fetchAllKeysetPages(async () => ({ items: [], nextCursor: 'c1' })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
