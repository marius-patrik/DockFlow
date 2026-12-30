import { describe, expect, test } from 'bun:test';
import { buildOfflinePlan } from '../../../packages/client/src/lib/build-offline-plan';
import { buildPortablePlaylist } from '../../../packages/client/src/lib/build-portable-playlist';
import { connectionAllowsDownload } from '../../../packages/client/src/lib/connection-allows-download';
import { estimateOfflineBytes } from '../../../packages/client/src/lib/estimate-offline-bytes';
import { formatOfflineBytes } from '../../../packages/client/src/lib/format-offline-bytes';
import { normalizeCachedDownloads } from '../../../packages/client/src/lib/normalize-cached-downloads';
import { offlineCollections } from '../../../packages/client/src/lib/offline-collections';
import { planEviction } from '../../../packages/client/src/lib/plan-eviction';
import { portableExportPaths } from '../../../packages/client/src/lib/portable-export-paths';
import { sanitizePathSegment } from '../../../packages/client/src/lib/sanitize-path-segment';
import { summarizeCachedDownloads } from '../../../packages/client/src/lib/summarize-cached-downloads';

const tracks = [
  {
    id: 1,
    title: 'One',
    artist: 'Yzomandias',
    album: 'Album A',
    durationMs: 180_000,
    sizeBytes: 30_000_000,
    residency: 'server',
    format: 'flac',
    trackNo: 1,
    favourite: true,
  },
  {
    id: 2,
    title: 'Two / Remix',
    artist: 'Yzomandias',
    album: 'Album A',
    durationMs: 120_000,
    sizeBytes: 20_000_000,
    residency: 'server',
    format: 'flac',
    trackNo: 2,
    favourite: false,
  },
  {
    id: 3,
    title: 'Client only',
    artist: 'Someone',
    album: 'Album B',
    durationMs: 60_000,
    sizeBytes: null,
    residency: 'client',
    format: 'mp3',
    trackNo: 1,
    favourite: true,
  },
];

describe('music offline', () => {
  test('quality estimates use bitrate × duration', () => {
    expect(estimateOfflineBytes(tracks[0]!, 'original')).toBe(30_000_000);
    expect(estimateOfflineBytes(tracks[0]!, 'normal')).toBe(2_880_000);
    expect(estimateOfflineBytes(tracks[0]!, 'low')).toBe(1_440_000);
  });

  test('collections group album/artist/favourites with downloadable counts', () => {
    const collections = offlineCollections(tracks);
    const album = collections.find((c) => c.kind === 'album' && c.key === 'Album A');
    expect(album?.downloadableIds).toEqual([1, 2]);
    const favourites = collections.find((c) => c.kind === 'favourites');
    expect(favourites?.trackIds).toEqual([1, 3]);
    expect(favourites?.downloadableIds).toEqual([1]);
  });

  test('plan skips non-server tracks and builds quality URLs', () => {
    const plan = buildOfflinePlan(tracks, 'high');
    expect(plan.items.map((item) => item.url)).toEqual([
      '/api/music/stream/1?quality=high',
      '/api/music/stream/2?quality=high',
    ]);
    expect(plan.skipped).toEqual([
      { trackId: 3, title: 'Client only', reason: 'not-server-resident' },
    ]);
  });

  test('unmetered-only respects save-data, cellular and slow types', () => {
    expect(connectionAllowsDownload(null, true)).toBe(true);
    expect(connectionAllowsDownload({ saveData: true }, true)).toBe(false);
    expect(connectionAllowsDownload({ type: 'cellular' }, true)).toBe(false);
    expect(connectionAllowsDownload({ effectiveType: '3g' }, true)).toBe(false);
    expect(connectionAllowsDownload({ effectiveType: '4g', type: 'wifi' }, true)).toBe(true);
    expect(connectionAllowsDownload({ saveData: true }, false)).toBe(true);
  });

  test('cache index normalisation drops junk and dedupes', () => {
    const downloads = normalizeCachedDownloads([
      { trackId: 1, quality: 'normal', bytes: 100, downloadedAtMs: 5, collections: ['album:A'] },
      { trackId: 1, quality: 'normal', bytes: 200, downloadedAtMs: 9, collections: [] },
      { trackId: -1, quality: 'normal' },
      { trackId: 2, quality: 'ultra' },
      'junk',
    ]);
    expect(downloads).toHaveLength(1);
    expect(downloads[0]!.bytes).toBe(200);
  });

  test('storage summary and oldest-first eviction', () => {
    const downloads = normalizeCachedDownloads([
      { trackId: 1, quality: 'low', bytes: 100, downloadedAtMs: 1, collections: ['album:A'] },
      { trackId: 2, quality: 'low', bytes: 300, downloadedAtMs: 2, collections: ['album:A'] },
      { trackId: 3, quality: 'high', bytes: 500, downloadedAtMs: 3, collections: [] },
    ]);
    const summary = summarizeCachedDownloads(downloads);
    expect(summary.totalBytes).toBe(900);
    expect(summary.byCollection[0]).toEqual({ ref: 'album:A', bytes: 400, trackCount: 2 });
    expect(planEviction(downloads, 600).map((d) => d.trackId)).toEqual([1, 2]);
    expect(planEviction(downloads, 0)).toEqual([]);
  });

  test('portable paths sanitise, number and dedupe; playlist renders', () => {
    const paths = portableExportPaths(tracks, 'original');
    expect(paths.map((entry) => entry.path)).toEqual([
      'Yzomandias/Album A/01 - One.flac',
      'Yzomandias/Album A/02 - Two _ Remix.flac',
    ]);
    expect(sanitizePathSegment('...', 'Unknown')).toBe('Unknown');
    const playlist = buildPortablePlaylist('Album A', [
      { path: paths[0]!.path, title: 'One', artist: 'Yzomandias', durationMs: 180_000 },
    ]);
    expect(playlist).toContain('#EXTINF:180,Yzomandias - One');
    expect(playlist).toContain(paths[0]!.path);
  });

  test('byte formatting', () => {
    expect(formatOfflineBytes(0)).toBe('0 B');
    expect(formatOfflineBytes(1536)).toBe('1.5 KB');
    expect(formatOfflineBytes(5 * 1024 ** 3)).toBe('5.0 GB');
  });
});
