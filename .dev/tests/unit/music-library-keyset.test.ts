import { describe, expect, test } from 'bun:test';
import { decodeMusicLibraryCursor } from '../../../packages/server/src/decode-music-library-cursor';
import { encodeMusicLibraryCursor } from '../../../packages/server/src/encode-music-library-cursor';
import { musicLibraryKeysetPage } from '../../../packages/server/src/music-library-keyset-page';

describe('music library keyset cursor (database.md §22)', () => {
  test('round-trips every sort tuple', () => {
    for (const cursor of [
      { sort: 'title', key: 'Blue in Green', id: 42 },
      { sort: 'artist', key: '', id: 7 },
      { sort: 'album', key: 'Kind of Blue', id: 9 },
      { sort: 'dateAdded', key: '2026-12-30T08:00:00.000Z', id: 3 },
    ] as const) {
      expect(decodeMusicLibraryCursor(encodeMusicLibraryCursor(cursor))).toEqual(cursor);
    }
  });

  test('malformed cursors fail closed with a named error', () => {
    expect(() => decodeMusicLibraryCursor('not-a-cursor!!')).toThrow('Invalid pagination cursor');
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    expect(() => decodeMusicLibraryCursor(encode({ sort: 'genre', key: 'x', id: 1 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeMusicLibraryCursor(encode({ sort: 'title', key: 'x', id: 0 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeMusicLibraryCursor(encode({ sort: 'title', key: 'x', id: 1.5 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() =>
      decodeMusicLibraryCursor(encode({ sort: 'dateAdded', key: 'nope', id: 1 })),
    ).toThrow('Invalid pagination cursor');
  });

  const row = (id: number, title: string, createdAt: string) => ({
    id,
    title,
    artist: `artist-${id}`,
    album: `album-${id}`,
    createdAt: new Date(createdAt),
  });

  test('probe row mints nextCursor from the last returned row', () => {
    const rows = [
      row(1, 'Alpha', '2026-12-28T08:00:00.000Z'),
      row(2, 'Beta', '2026-12-29T08:00:00.000Z'),
      row(3, 'Gamma', '2026-12-30T08:00:00.000Z'),
    ];
    const page = musicLibraryKeysetPage(rows, 2, 'title');
    expect(page.tracks.map((track) => track.id)).toEqual([1, 2]);
    expect(decodeMusicLibraryCursor(page.nextCursor!)).toEqual({
      sort: 'title',
      key: 'Beta',
      id: 2,
    });
  });

  test('exact page ends with nextCursor null', () => {
    const rows = [row(1, 'Alpha', '2026-12-28T08:00:00.000Z')];
    const page = musicLibraryKeysetPage(rows, 2, 'title');
    expect(page.tracks.map((track) => track.id)).toEqual([1]);
    expect(page.nextCursor).toBeNull();
  });

  test('dateAdded cursor carries the ISO instant of the last row', () => {
    const rows = [
      row(3, 'Gamma', '2026-12-30T08:00:00.000Z'),
      row(2, 'Beta', '2026-12-29T08:00:00.000Z'),
      row(1, 'Alpha', '2026-12-28T08:00:00.000Z'),
    ];
    const page = musicLibraryKeysetPage(rows, 2, 'dateAdded');
    expect(page.tracks.map((track) => track.id)).toEqual([3, 2]);
    expect(decodeMusicLibraryCursor(page.nextCursor!)).toEqual({
      sort: 'dateAdded',
      key: '2026-12-29T08:00:00.000Z',
      id: 2,
    });
  });

  test('empty result is an empty page with nextCursor null', () => {
    expect(musicLibraryKeysetPage([], 50, 'artist')).toEqual({
      tracks: [],
      nextCursor: null,
    });
  });
});
