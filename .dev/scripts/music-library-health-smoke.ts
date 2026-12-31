/**
 * Music slice 30 smoke: duplicate grouping/keep-best, missing/corrupt
 * classification with a real ffprobe on a corrupt file and a generated
 * valid file, relink ranking, source usage/quota, backup round-trip
 * + restore plan, and procedure presence in the router (auto-MCP).
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildLibraryBackup } from '../../packages/client/src/lib/build-library-backup';
import { classifyTrackHealth } from '../../packages/client/src/lib/classify-track-health';
import { duplicateGroups } from '../../packages/client/src/lib/duplicate-groups';
import type { HealthTrack } from '../../packages/client/src/lib/music-library-health';
import { parseLibraryBackup } from '../../packages/client/src/lib/parse-library-backup';
import { relinkSuggestions } from '../../packages/client/src/lib/relink-suggestions';
import { restorePlan } from '../../packages/client/src/lib/restore-plan';
import { sourceUsage } from '../../packages/client/src/lib/source-usage';
import { probeAudio } from '../../packages/server/src/music/probe-audio';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function track(partial: Partial<HealthTrack> & { id: number }): HealthTrack {
  return {
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    durationMs: 200_000,
    isrc: null,
    residency: 'server',
    location: '/data/music/objects/abc.flac',
    format: 'flac',
    sizeBytes: 20_000_000,
    source: 'upload',
    favourite: false,
    rating: 0,
    artworkUrl: null,
    ...partial,
  };
}

const groups = duplicateGroups([
  track({ id: 1, isrc: 'CZ-A01-23-00001', format: 'mp3', sizeBytes: 5_000_000 }),
  track({ id: 2, isrc: 'CZA012300001' }),
  track({ id: 3, title: 'Other' }),
]);
check('isrc duplicate group', groups.length === 1 && groups[0]?.keepBestId === 2);
check(
  'missing classification',
  classifyTrackHealth(track({ id: 1 }), { exists: false, sizeBytes: null }).state === 'missing',
);
const suggestions = relinkSuggestions(track({ id: 1, title: 'Blue Sky', artist: 'Eva' }), [
  { objectName: 'Eva - Blue Sky.flac', sizeBytes: 20_000_000 },
]);
check('relink suggestion ranked', suggestions[0]?.score === 120, `${suggestions[0]?.score}`);
export const usage = sourceUsage([track({ id: 1, sizeBytes: 600 })], 500);
check('quota overage flagged', usage.overQuota && usage.serverBytes === 600);

const backup = buildLibraryBackup(
  [track({ id: 1, isrc: 'CZA012300001' }), track({ id: 2, title: 'Second' })],
  [{ name: 'Mix', kind: 'manual', trackIds: [1, 2], rules: null }],
  new Date().toISOString(),
);
check('backup strips absolute paths', backup.tracks[0]?.objectName === 'abc.flac');
const plan = restorePlan(parseLibraryBackup(JSON.parse(JSON.stringify(backup))), [
  track({ id: 9, isrc: 'cz-a01-23-00001' }),
]);
check('restore skips existing, creates new', plan.skipped === 1 && plan.create.length === 1);

// Real ffprobe: corrupt bytes classify corrupt, generated sine is ok.
const dir = await mkdtemp(join(tmpdir(), 'dockflow-music-health-'));
try {
  const corrupt = join(dir, 'corrupt.mp3');
  await Bun.write(corrupt, 'this is not audio at all, just text pretending');
  const corruptProbe = await probeAudio(corrupt);
  check('corrupt file fails probe', corruptProbe === null);
  check(
    'corrupt classification',
    classifyTrackHealth(track({ id: 1, location: corrupt }), {
      exists: true,
      sizeBytes: 44,
      probeOk: corruptProbe != null,
    }).state === 'corrupt',
  );

  const valid = join(dir, 'valid.mp3');
  const gen = Bun.spawn(
    [
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000:duration=1',
      valid,
    ],
    { stdout: 'ignore', stderr: 'ignore' },
  );
  await gen.exited;
  const validProbe = await probeAudio(valid);
  check('valid file probes ok', validProbe != null && (validProbe.durationMs ?? 0) > 0);
} finally {
  await rm(dir, { recursive: true, force: true });
}

const { musicRouter } = await import('../../packages/server/src/music');
const procedures = (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })
  ._def.procedures;
for (const name of [
  'libraryHealth',
  'resolveDuplicates',
  'relinkTrack',
  'removeQuarantined',
  'backupLibrary',
  'restoreLibrary',
]) {
  check(`procedure music.${name} present (auto-MCP)`, name in procedures);
}

console.log(failures ? `${failures} FAILURES` : 'ALL PASS');
process.exit(failures ? 1 : 0);
