/**
 * Music slice 19 smoke: offline collections/plans, quality estimates,
 * unmetered decision, cache-index summary + eviction, portable export
 * paths/playlist, a real ffmpeg transcode-cache render (cached on
 * second call), and MCP projection of the offline procedures.
 */
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { buildOfflinePlan } from '../../packages/client/src/lib/build-offline-plan';
import { buildPortablePlaylist } from '../../packages/client/src/lib/build-portable-playlist';
import { connectionAllowsDownload } from '../../packages/client/src/lib/connection-allows-download';
import { normalizeCachedDownloads } from '../../packages/client/src/lib/normalize-cached-downloads';
import { offlineCollections } from '../../packages/client/src/lib/offline-collections';
import { planEviction } from '../../packages/client/src/lib/plan-eviction';
import { portableExportPaths } from '../../packages/client/src/lib/portable-export-paths';
import { summarizeCachedDownloads } from '../../packages/client/src/lib/summarize-cached-downloads';
import {
  musicOfflineProcedures,
  transcodeCacheFile,
} from '../../packages/server/src/music-offline';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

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
    title: 'Two',
    artist: 'Yzomandias',
    album: 'Album A',
    durationMs: 120_000,
    sizeBytes: 20_000_000,
    residency: 'client',
    format: 'mp3',
    trackNo: 2,
    favourite: false,
  },
];

const collections = offlineCollections(tracks);
check(
  'album collection downloadable subset',
  collections.some((c) => c.kind === 'album' && c.downloadableIds.length === 1),
);
const plan = buildOfflinePlan(tracks, 'normal');
check(
  'plan url + skip',
  plan.items[0]?.url === '/api/music/stream/1?quality=normal' && plan.skipped.length === 1,
);
check('unmetered decision', !connectionAllowsDownload({ type: 'cellular' }, true));
const downloads = normalizeCachedDownloads([
  { trackId: 1, quality: 'low', bytes: 100, downloadedAtMs: 1, collections: ['album:Album A'] },
  { trackId: 2, quality: 'low', bytes: 900, downloadedAtMs: 2, collections: [] },
]);
check('summary', summarizeCachedDownloads(downloads).totalBytes === 1000);
check('eviction oldest first', planEviction(downloads, 950)[0]?.trackId === 1);
const paths = portableExportPaths(tracks, 'original');
check('portable path', paths[0]?.path === 'Yzomandias/Album A/01 - One.flac');
check(
  'portable playlist',
  buildPortablePlaylist('Album A', [
    { path: paths[0]!.path, title: 'One', artist: 'Yzomandias', durationMs: 180_000 },
  ]).includes('#EXTM3U'),
);

// Real transcode: 2 s sine WAV -> cached AAC at low tier, twice.
const scratch = path.join(process.cwd(), '.scratch-offline-smoke');
await mkdir(scratch, { recursive: true });
const source = path.join(scratch, 'tone.wav');
const gen = Bun.spawn(
  [
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=2',
    source,
  ],
  { stdout: 'pipe', stderr: 'pipe' },
);
check('fixture rendered', (await gen.exited) === 0);
const first = await transcodeCacheFile(source, 'low');
const firstSize = Bun.file(first).size;
const second = await transcodeCacheFile(source, 'low');
check('transcode cached', first === second && firstSize > 1000, `${firstSize} bytes`);
await rm(scratch, { recursive: true, force: true });

const procedureNames = Object.keys(musicOfflineProcedures);
check(
  'procedures present',
  [
    'offlineCollections',
    'offlinePlan',
    'offlineStorage',
    'clearTranscodeCache',
    'portableExport',
    'syncManifest',
  ].every((name) => procedureNames.includes(name)),
  procedureNames.join(','),
);

console.log(
  failures === 0 ? 'music-offline-smoke: all ok' : `music-offline-smoke: ${failures} FAIL`,
);
process.exit(failures === 0 ? 0 : 1);
