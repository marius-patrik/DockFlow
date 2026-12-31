/**
 * Music library sources smoke (slice 39): catalogue, classification,
 * incremental diff, watch coalescing, upload plan, remote validation,
 * share access, procedure presence. Pure — no DB.
 */
import { classifyIngestFiles } from '../../packages/client/src/lib/classify-ingest-files';
import { coalesceWatchEvents } from '../../packages/client/src/lib/coalesce-watch-events';
import { libraryShareAccess } from '../../packages/client/src/lib/library-share-access';
import { librarySourceCatalogue } from '../../packages/client/src/lib/library-source-catalogue';
import { planChunkedUpload } from '../../packages/client/src/lib/plan-chunked-upload';
import { planIncrementalScan } from '../../packages/client/src/lib/plan-incremental-scan';
import { validateRemoteSource } from '../../packages/client/src/lib/validate-remote-source';
import { musicLibrarySourceProcedures } from '../../packages/server/src/music-library-sources';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

check('catalogue 10 kinds', librarySourceCatalogue().length === 10);
check('classify', classifyIngestFiles(['a.flac', 'b.m3u8', 'c.exe']).counts.audio === 1);
check(
  'incremental diff',
  planIncrementalScan(
    [{ path: 'a.mp3', sizeBytes: 1, modifiedMs: 1 }],
    [
      { path: 'a.mp3', sizeBytes: 1, modifiedMs: 1 },
      { path: 'b.mp3', sizeBytes: 1, modifiedMs: 1 },
    ],
  ).added[0] === 'b.mp3',
);
check(
  'watch coalesce',
  coalesceWatchEvents(
    [
      { path: 'a.mp3', type: 'add', atMs: 1 },
      { path: 'a.mp3', type: 'remove', atMs: 2 },
    ],
    100,
    1000,
  ).actions.length === 0,
);
check('upload plan', planChunkedUpload({ sizeBytes: 1024 * 1024 }).chunkCount === 1);
check(
  'subsonic validate',
  validateRemoteSource('subsonic', {
    url: 'https://music.example.com',
    username: 'u',
    password: 'p',
  }).ok,
);
check('isolation', !libraryShareAccess({ ownerId: 'a', viewerId: 'b' }).canRead);
for (const name of [
  'librarySourceCatalogue',
  'classifyIngest',
  'planLibraryScan',
  'watchPlan',
  'scanProgress',
  'uploadPlan',
  'validateRemoteSource',
  'libraryShareAccess',
] as const) {
  check(`procedure ${name}`, name in musicLibrarySourceProcedures);
}

if (failures > 0) {
  console.error(`music-library-sources-smoke: ${failures} failures`);
  process.exit(1);
}
console.log('music-library-sources-smoke: all ok');
