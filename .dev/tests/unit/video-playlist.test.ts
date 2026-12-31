import { describe, expect, test } from 'bun:test';
import { chapterIndexAt } from '../../../packages/client/src/lib/chapter-index-at';
import { chapterMarkers } from '../../../packages/client/src/lib/chapter-markers';
import { dedupePlaylistRows } from '../../../packages/client/src/lib/dedupe-playlist-rows';
import { filterPlaylistRows } from '../../../packages/client/src/lib/filter-playlist-rows';
import { insertPlayNext } from '../../../packages/client/src/lib/insert-play-next';
import { movePlaylistItem } from '../../../packages/client/src/lib/move-playlist-item';
import { nextPlayIndex } from '../../../packages/client/src/lib/next-play-index';
import { normalizeItemMetadataPatch } from '../../../packages/client/src/lib/normalize-item-metadata-patch';
import { parseBookmarks } from '../../../packages/client/src/lib/parse-bookmarks';
import { virtualWindow } from '../../../packages/client/src/lib/perf/virtual-window';
import { playlistTotals } from '../../../packages/client/src/lib/playlist-totals';
import { scanDeadEntries } from '../../../packages/client/src/lib/scan-dead-entries';
import { serializeBookmarks } from '../../../packages/client/src/lib/serialize-bookmarks';
import { serializeXspf } from '../../../packages/client/src/lib/serialize-xspf';
import { shufflePlaylistOrder } from '../../../packages/client/src/lib/shuffle-playlist-order';
import { sortPlaylistRows } from '../../../packages/client/src/lib/sort-playlist-rows';
import type { PlaylistRow } from '../../../packages/client/src/lib/video-playlist';
import { chapterStepTarget } from '../../../packages/client/src/lib/video-playlist-chapter-step-target';

function row(id: number, title: string, extra: Partial<PlaylistRow> = {}): PlaylistRow {
  return {
    id,
    target: `media/${title}.mkv`,
    title,
    durationSec: 60 * id,
    artist: null,
    album: null,
    track: null,
    rating: 0,
    watched: false,
    missing: false,
    kind: 'movie',
    ...extra,
  };
}

const rows = [
  row(1, 'Žluťoučký', { artist: 'B', rating: 5, durationSec: 300 }),
  row(2, 'Alpha', { artist: null, rating: 1, durationSec: null }),
  row(3, 'beta', { artist: 'A', rating: 3, durationSec: 120, watched: true }),
];

describe('video playlist helpers (slice 13)', () => {
  test('sorts by column, nulls last both directions, stable', () => {
    expect(sortPlaylistRows(rows, 'title').map((r) => r.id)).toEqual([2, 3, 1]);
    expect(sortPlaylistRows(rows, 'duration').map((r) => r.id)).toEqual([3, 1, 2]);
    expect(sortPlaylistRows(rows, 'duration', 'desc').map((r) => r.id)).toEqual([1, 3, 2]);
    expect(sortPlaylistRows(rows, 'artist', 'desc').map((r) => r.id)).toEqual([1, 3, 2]);
    expect(sortPlaylistRows(rows, 'rating', 'desc').map((r) => r.id)).toEqual([1, 3, 2]);
  });

  test('filters diacritics-insensitively', () => {
    expect(filterPlaylistRows(rows, 'zlutoucky').map((r) => r.id)).toEqual([1]);
    expect(filterPlaylistRows(rows, '  ').length).toBe(3);
  });

  test('drag reorder, dedupe, dead scan, totals', () => {
    expect(movePlaylistItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(movePlaylistItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
    const dup = [...rows, row(4, 'Alpha')];
    expect(dedupePlaylistRows(dup).removed).toBe(1);
    const scan = scanDeadEntries([...rows, row(5, 'Gone', { missing: true })]);
    expect(scan.dead.map((r) => r.id)).toEqual([5]);
    const totals = playlistTotals(rows, 0, 60);
    expect(totals.totalSec).toBe(420);
    expect(totals.remainingSec).toBe(360);
    expect(totals.unknownDurations).toBe(1);
  });

  test('seeded shuffle is deterministic and can keep the playing entry', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shufflePlaylistOrder(items, 42)).toEqual(shufflePlaylistOrder(items, 42));
    expect([...shufflePlaylistOrder(items, 42)].sort()).toEqual(items);
    expect(shufflePlaylistOrder(items, 42, 2)[0]).toBe(3);
  });

  test('next index honours repeat, shuffle order and skip-watched', () => {
    expect(nextPlayIndex({ length: 3, current: 2, repeat: 'off' })).toBeNull();
    expect(nextPlayIndex({ length: 3, current: 2, repeat: 'all' })).toBe(0);
    expect(nextPlayIndex({ length: 3, current: 1, repeat: 'one' })).toBe(1);
    expect(nextPlayIndex({ length: 4, current: 2, repeat: 'off', order: [2, 0, 3, 1] })).toBe(0);
    expect(
      nextPlayIndex({
        length: 3,
        current: 0,
        repeat: 'off',
        watched: [false, true, false],
        skipWatched: true,
      }),
    ).toBe(2);
    expect(insertPlayNext(['a', 'b', 'c'], 0, ['x'])).toEqual(['a', 'x', 'b', 'c']);
  });

  test('virtual window covers a 10k playlist', () => {
    const win = virtualWindow({
      count: 10_000,
      scrollTop: 28_000,
      rowHeight: 28,
      viewportHeight: 560,
      overscan: 8,
    });
    expect(win.start).toBe(992);
    expect(win.end - win.start).toBeLessThan(60);
    expect(win.totalHeight).toBe(280_000);
  });

  test('chapter navigation and markers', () => {
    const chapters = [
      { startSec: 0, endSec: 60, title: 'Intro' },
      { startSec: 60, endSec: 180, title: 'Main' },
      { startSec: 180, endSec: 240, title: null },
    ];
    expect(chapterIndexAt(chapters, 90)).toBe(1);
    expect(chapterStepTarget(chapters, 90, 1)).toBe(180);
    expect(chapterStepTarget(chapters, 90, -1)).toBe(60); // >3s in: restart
    expect(chapterStepTarget(chapters, 61, -1)).toBe(0);
    expect(chapterStepTarget(chapters, 200, 1)).toBeNull();
    const markers = chapterMarkers(chapters, 240);
    expect(markers.map((m) => m.label)).toEqual(['Main', 'Chapter 3']);
    expect(markers[0]?.percent).toBe(25);
  });

  test('bookmark export/import round-trip, XSPF, metadata patch', () => {
    const bookmarks = [{ path: 'a.mkv', positionSec: 90, name: 'Scene' }];
    expect(parseBookmarks(serializeBookmarks(bookmarks))).toEqual(bookmarks);
    expect(() => parseBookmarks('{"nope":1}')).toThrow();
    const xspf = serializeXspf('My <List>', [row(1, 'A & B', { artist: 'X', durationSec: 90 })]);
    expect(xspf).toContain('<title>My &lt;List&gt;</title>');
    expect(xspf).toContain('<duration>90000</duration>');
    const signed = [
      { path: 'https://u:p@cdn.example/a.mkv?sig=sekret&v=1', positionSec: 5, name: 'S' },
    ];
    expect(parseBookmarks(serializeBookmarks(signed))).toEqual([
      { path: 'https://cdn.example/a.mkv?v=1', positionSec: 5, name: 'S' },
    ]);
    const xspfSigned = serializeXspf('L', [
      row(2, 'B', { target: 'https://cdn.example/b.mkv?token=sekret&quality=hd' }),
    ]);
    expect(xspfSigned).toContain('<location>https://cdn.example/b.mkv?quality=hd</location>');
    expect(normalizeItemMetadataPatch({ rating: 9, track: 0 })).toEqual({ rating: 5, track: 1 });
    expect(() => normalizeItemMetadataPatch({ title: '  ' })).toThrow();
  });
});
