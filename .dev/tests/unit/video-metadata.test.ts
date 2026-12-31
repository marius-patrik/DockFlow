import { describe, expect, test } from 'bun:test';
import { browseLibrary } from '../../../packages/client/src/lib/browse-library';
import { classifyLibraryView } from '../../../packages/client/src/lib/classify-library-view';
import { describeStream } from '../../../packages/client/src/lib/describe-stream';
import { formatBitrate } from '../../../packages/client/src/lib/format-bitrate';
import { groupCollections } from '../../../packages/client/src/lib/group-collections';
import { groupShows } from '../../../packages/client/src/lib/group-shows';
import { isHdrStream } from '../../../packages/client/src/lib/is-hdr-stream';
import { normalizeTagPatch } from '../../../packages/client/src/lib/normalize-tag-patch';
import { normalizeTags } from '../../../packages/client/src/lib/normalize-tags';
import { parseLibraryImport } from '../../../packages/client/src/lib/parse-library-import';
import { playbackStatistics } from '../../../packages/client/src/lib/playback-statistics';
import { rankPosterCandidates } from '../../../packages/client/src/lib/rank-poster-candidates';
import { serializeLibraryExport } from '../../../packages/client/src/lib/serialize-library-export';
import { verifyChecksum } from '../../../packages/client/src/lib/verify-checksum';
import type {
  LibraryViewItem,
  MediaStreamDetail,
} from '../../../packages/client/src/lib/video-metadata';
import { findDuplicates } from '../../../packages/client/src/lib/video-metadata-find-duplicates';

function item(id: number, title: string, extra: Partial<LibraryViewItem> = {}): LibraryViewItem {
  return {
    id,
    path: `media/${title}.mkv`,
    title,
    kind: 'other',
    year: null,
    season: null,
    episode: null,
    durationSec: 3600,
    sizeBytes: 1_000_000 * id,
    width: 1920,
    height: 1080,
    rating: 0,
    watched: false,
    favourite: false,
    missing: false,
    tags: {},
    ...extra,
  };
}

const library = [
  item(1, 'Dune', { kind: 'movie', year: 2021, rating: 5, tags: { genre: 'Sci-Fi' } }),
  item(2, 'Dune Part Two', { kind: 'movie', year: 2024, tags: { genre: 'Sci-Fi' } }),
  item(3, 'Severance', { kind: 'show', season: 1, episode: 1, watched: true }),
  item(4, 'Severance', { kind: 'show', season: 1, episode: 3 }),
  item(5, 'Severance', { kind: 'show', season: 2, episode: 1 }),
  item(6, 'Artist - Song (Official Video)', { durationSec: 210, tags: { artist: 'Artist' } }),
  item(7, 'Home clip', { height: 480, width: 640 }),
];

describe('library views', () => {
  test('classifies movies, shows, music videos and other', () => {
    expect(library.map(classifyLibraryView)).toEqual([
      'movies',
      'movies',
      'shows',
      'shows',
      'shows',
      'music-videos',
      'other',
    ]);
    expect(classifyLibraryView(item(8, 'Live set', { path: 'Music Videos/live.mkv' }))).toBe(
      'music-videos',
    );
  });

  test('groups shows by season with missing episodes', () => {
    const shows = groupShows(library);
    expect(shows).toHaveLength(1);
    expect(shows[0]?.episodeCount).toBe(3);
    expect(shows[0]?.watchedCount).toBe(1);
    expect(shows[0]?.seasons[0]?.missingEpisodes).toEqual([2]);
    expect(shows[0]?.seasons[1]?.episodes[0]?.episode).toBe(1);
  });

  test('groups collections by franchise base and tag', () => {
    const collections = groupCollections([
      ...library,
      item(9, 'Alien', { kind: 'movie', year: 1979, tags: { collection: 'Alien Saga' } }),
      item(10, 'Aliens', { kind: 'movie', year: 1986, tags: { collection: 'Alien Saga' } }),
    ]);
    expect(collections.map((c) => c.name)).toEqual(['Alien Saga', 'Dune']);
    expect(collections[1]?.items.map((i) => i.year)).toEqual([2021, 2024]);
  });

  test('finds duplicates by hash, size+duration, title+duration', () => {
    const dupes = findDuplicates(
      [
        item(1, 'Film', { sizeBytes: 500, durationSec: 100 }),
        item(2, 'Film copy', { sizeBytes: 500, durationSec: 100 }),
        item(3, 'Příběh', { sizeBytes: 700, durationSec: 200 }),
        item(4, 'Pribeh', { sizeBytes: 701, durationSec: 201 }),
        item(5, 'Unique', { sizeBytes: 900, durationSec: 300 }),
        item(6, 'Hashed A', { sizeBytes: 1, durationSec: 10 }),
        item(7, 'Hashed B', { sizeBytes: 2, durationSec: 20 }),
      ],
      { 6: 'abc', 7: 'abc' },
    );
    expect(dupes.map((g) => g.reason).sort()).toEqual([
      'same-hash',
      'same-size-duration',
      'same-title-duration',
    ]);
  });

  test('browses with filters and sorts', () => {
    expect(browseLibrary(library, { view: 'movies' }).map((i) => i.id)).toEqual([1, 2]);
    expect(browseLibrary(library, { genre: 'sci-fi', minRating: 4 }).map((i) => i.id)).toEqual([1]);
    expect(browseLibrary(library, { resolution: 'sd' }).map((i) => i.id)).toEqual([7]);
    expect(browseLibrary(library, { watched: 'watched' }).map((i) => i.id)).toEqual([3]);
    expect(browseLibrary(library, { yearFrom: 2022 }).map((i) => i.id)).toEqual([2]);
    expect(browseLibrary(library, {}, 'year')[0]?.id).toBe(2);
  });

  test('ranks poster candidates same-stem first', () => {
    expect(
      rankPosterCandidates('Dune.mkv', ['fanart.jpg', 'poster.jpg', 'Dune.jpg', 'notes.txt']),
    ).toEqual(['Dune.jpg', 'poster.jpg', 'fanart.jpg']);
  });
});

function stream(extra: Partial<MediaStreamDetail> = {}): MediaStreamDetail {
  return {
    index: 0,
    kind: 'video',
    codec: 'hevc',
    profile: 'Main 10',
    level: 150,
    width: 3840,
    height: 2160,
    fps: 23.976,
    pixFmt: 'yuv420p10le',
    bitDepth: 10,
    colorSpace: 'bt2020nc',
    colorTransfer: 'smpte2084',
    colorPrimaries: 'bt2020',
    channels: null,
    channelLayout: null,
    sampleRate: null,
    bitrate: 25_000_000,
    language: null,
    title: null,
    isDefault: true,
    isForced: false,
    attachedPic: false,
    filename: null,
    mimetype: null,
    ...extra,
  };
}

describe('media information', () => {
  test('describes HDR video and audio streams', () => {
    const video = stream();
    expect(isHdrStream(video)).toBe(true);
    expect(describeStream(video)).toContain('3840×2160');
    expect(describeStream(video)).toContain('HDR');
    expect(describeStream(video)).toContain('25.00 Mb/s');
    const audio = stream({
      index: 1,
      kind: 'audio',
      codec: 'aac',
      profile: 'LC',
      level: null,
      width: null,
      height: null,
      fps: null,
      pixFmt: null,
      bitDepth: null,
      channels: 6,
      channelLayout: '5.1',
      sampleRate: 48000,
      bitrate: 320_000,
      language: 'ces',
    });
    expect(describeStream(audio)).toContain('5.1');
    expect(describeStream(audio)).toContain('48.0 kHz');
    expect(formatBitrate(null)).toBe('—');
  });

  test('normalises tags and tag patches', () => {
    const rows = normalizeTags({ encoder: 'Lavf', title: 'Film', genre: 'Drama', empty: ' ' });
    expect(rows.map((r) => r.label)).toEqual(['Title', 'Genre', 'Encoder']);
    expect(normalizeTagPatch({ title: 'New', bogus: 'x', GENRE: 'Comedy' })).toEqual([
      { key: 'title', value: 'New' },
      { key: 'genre', value: 'Comedy' },
    ]);
  });

  test('playback statistics: frames, bitrate graph, buffer health', () => {
    const stats = playbackStatistics([
      { atSec: 0, bitrateBps: 1_000_000, bufferSec: 20, decodedFrames: 100, droppedFrames: 2 },
      { atSec: 5, bitrateBps: 3_000_000, bufferSec: 12, decodedFrames: 220, droppedFrames: 6 },
      { atSec: 10, bitrateBps: null, bufferSec: 2, decodedFrames: 340, droppedFrames: 10 },
    ]);
    expect(stats.decodedFrames).toBe(340);
    expect(stats.droppedFrames).toBe(10);
    expect(stats.averageBitrateBps).toBe(2_000_000);
    expect(stats.peakBitrateBps).toBe(3_000_000);
    expect(stats.bufferHealth).toBe('critical');
    expect(stats.bitrateGraph).toHaveLength(2);
    expect(playbackStatistics([]).bufferHealth).toBe('unknown');
  });

  test('checksum verification states', () => {
    expect(verifyChecksum('ABC', 'abc').status).toBe('match');
    expect(verifyChecksum('abc', 'def').status).toBe('mismatch');
    expect(verifyChecksum('abc', null).status).toBe('unknown');
  });

  test('library export/import round-trip with validation', () => {
    const exported = serializeLibraryExport(
      [{ path: 'a.mkv', title: 'A', kind: 'movie', year: 2000, rating: 9, watched: true }],
      [{ name: 'Favs', paths: ['a.mkv'] }],
      [{ path: 'a.mkv', positionSec: 42, name: 'Scene' }],
      '2026-12-27T00:00:00.000Z',
    );
    const parsed = parseLibraryImport(exported);
    expect(parsed.items[0]?.rating).toBe(5);
    expect(parsed.items[0]?.watched).toBe(true);
    expect(parsed.playlists[0]?.paths).toEqual(['a.mkv']);
    expect(parsed.bookmarks[0]?.positionSec).toBe(42);
    const signedExport = serializeLibraryExport(
      [{ path: 'https://u:p@cdn.example/a.mkv?token=sekret&quality=hd', title: 'A' }],
      [{ name: 'Favs', paths: ['https://cdn.example/a.mkv?X-Goog-Signature=zzz&quality=hd'] }],
      [{ path: 'https://cdn.example/a.mkv#access_token=sekret', positionSec: 1, name: 'S' }],
      '2026-12-30T00:00:00.000Z',
    );
    expect(signedExport.items[0]?.path).toBe('https://cdn.example/a.mkv?quality=hd');
    expect(signedExport.playlists[0]?.paths).toEqual(['https://cdn.example/a.mkv?quality=hd']);
    expect(signedExport.bookmarks[0]?.path).toBe('https://cdn.example/a.mkv');
    const signedImport = parseLibraryImport({
      version: 1,
      items: [{ path: 'https://cdn.example/b.mkv?api_key=sekret&v=2' }],
      playlists: [
        {
          name: 'Shared',
          paths: [
            'https://cdn.example/b.mkv?token=one&v=2',
            'https://cdn.example/b.mkv?token=two&v=2',
          ],
        },
      ],
      bookmarks: [{ path: 'https://cdn.example/b.mkv?sig=sekret', positionSec: 3, name: 'S' }],
    });
    expect(signedImport.items[0]?.path).toBe('https://cdn.example/b.mkv?v=2');
    expect(signedImport.items[0]?.title).toBe('https://cdn.example/b.mkv?v=2');
    expect(signedImport.playlists[0]?.paths).toEqual(['https://cdn.example/b.mkv?v=2']);
    expect(signedImport.bookmarks[0]?.path).toBe('https://cdn.example/b.mkv');
    expect(() => parseLibraryImport({ version: 2 })).toThrow('version');
    expect(() => parseLibraryImport(null)).toThrow('object');
  });
});
