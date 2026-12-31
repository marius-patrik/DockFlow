import { describe, expect, test } from 'bun:test';
import { fetchAllMusicPlaylistPages } from '@dockflow/plugin-music/functions/fetch-all-music-playlist-pages';
import { normalizePlaylistDetails } from '../../../packages/client/src/lib/normalize-playlist-details';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { musicPlaylistsKeysetPage } from '../../../packages/server/src/music-playlists-keyset-page';

const row = (id: number, minute: number, name: string, trashed = false, pinned = false) => ({
  id,
  name,
  createdAt: new Date(Date.UTC(2026, 11, 30, 10, minute)),
  details: normalizePlaylistDetails({
    pinned,
    deletedAt: trashed ? '2026-12-30T10:00:00.000Z' : null,
  }),
});
const visible = (item: ReturnType<typeof row>) => !item.details.deletedAt;

describe('music playlists keyset pagination (database.md §22)', () => {
  test('probe row mints a cursor carrying the last fetched tuple', () => {
    const page = musicPlaylistsKeysetPage(
      [row(1, 1, 'a'), row(2, 2, 'b'), row(3, 3, 'c')],
      2,
      visible,
    );
    expect(page.items.map((item) => item.id)).toEqual([1, 2]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: row(2, 2, 'b').createdAt.toISOString(),
      id: '2',
    });
  });

  test('trashed rows ride the cursor but stay out of items', () => {
    const page = musicPlaylistsKeysetPage(
      [row(1, 1, 'gone', true), row(2, 2, 'also gone', true), row(3, 3, 'kept')],
      2,
      visible,
    );
    expect(page.items).toEqual([]);
    expect(decodeKeysetCursor(page.nextCursor as string).id).toBe('2');
  });

  test('exact page and empty page end with a null cursor', () => {
    expect(musicPlaylistsKeysetPage([row(1, 1, 'a')], 1, visible).nextCursor).toBeNull();
    expect(musicPlaylistsKeysetPage([], 2, visible)).toEqual({ items: [], nextCursor: null });
  });

  test('paging visits every visible playlist once, sidebar order over the whole set', async () => {
    const all = [
      row(1, 5, 'zebra'),
      row(2, 5, 'gone', true),
      row(3, 5, 'apple'),
      row(4, 6, 'pinned last-created', false, true),
      row(5, 6, 'mango'),
    ];
    const result = await fetchAllMusicPlaylistPages(async (cursor) => {
      const after = cursor ? decodeKeysetCursor(cursor) : null;
      const remaining = after
        ? all.filter(
            (item) =>
              item.createdAt.toISOString() > after.createdAt ||
              (item.createdAt.toISOString() === after.createdAt && item.id > Number(after.id)),
          )
        : all;
      return musicPlaylistsKeysetPage(remaining.slice(0, 3), 2, visible);
    });
    expect(result.map((item) => item.name)).toEqual([
      'pinned last-created',
      'apple',
      'mango',
      'zebra',
    ]);
  });

  test('a repeated cursor fails closed with a named error', async () => {
    await expect(
      fetchAllMusicPlaylistPages(async () => ({ items: [row(1, 1, 'a')], nextCursor: 'same' })),
    ).rejects.toThrow('Music playlist pagination made no progress');
  });

  test('malformed cursors fail closed with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});
