import { describe, expect, test } from 'bun:test';
import { fetchAllBrowserBookmarks } from '../../../plugins/browser/functions/browser-bookmarks/fetch-all-browser-bookmarks';
import type { BrowserBookmark } from '../../../plugins/browser/functions/browser-client';

/**
 * Import dedupe walks every bookmarks keyset page (§22):
 * pages concatenate in cursor order until nextCursor is null.
 */

const bookmark = (id: number): BrowserBookmark =>
  ({ id, url: `https://example.invalid/${id}` }) as BrowserBookmark;

describe('fetchAllBrowserBookmarks', () => {
  test('walks pages in cursor order until the null cursor', async () => {
    const cursors: (string | undefined)[] = [];
    const pages = new Map<
      string | undefined,
      { items: BrowserBookmark[]; nextCursor: string | null }
    >([
      [undefined, { items: [bookmark(3), bookmark(2)], nextCursor: 'page-2' }],
      ['page-2', { items: [bookmark(1)], nextCursor: null }],
    ]);
    const all = await fetchAllBrowserBookmarks(async (cursor) => {
      cursors.push(cursor);
      return pages.get(cursor)!;
    });
    expect(cursors).toEqual([undefined, 'page-2']);
    expect(all.map((entry) => entry.id)).toEqual([3, 2, 1]);
  });

  test('a repeated cursor stops the walk with the rows already fetched', async () => {
    const all = await fetchAllBrowserBookmarks(async () => ({
      items: [bookmark(1)],
      nextCursor: 'same',
    }));
    expect(all.map((entry) => entry.id)).toEqual([1, 1]);
  });

  test('an empty first page returns an empty list', async () => {
    const all = await fetchAllBrowserBookmarks(async () => ({ items: [], nextCursor: null }));
    expect(all).toEqual([]);
  });
});
