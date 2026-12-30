/**
 * Music slice 13 smoke: creation tools — clip planning (ringtone cap,
 * fade shrink), filter/encoder argv, mixtape chapter timing with
 * crossfade overlap, ffmetadata/CUE generation, real ffmpeg renders
 * (ringtone clip with fades+normalise, crossfaded mixtape with
 * embedded chapters probed back), and MCP projection of the creation
 * procedures.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { clipFilterChain } from '../../packages/client/src/lib/clip-filter-chain';
import { encoderArgs } from '../../packages/client/src/lib/encoder-args';
import { mixtapeCueSheet } from '../../packages/client/src/lib/mixtape-cue-sheet';
import { mixtapeFfmetadata } from '../../packages/client/src/lib/mixtape-ffmetadata';
import { planClip } from '../../packages/client/src/lib/plan-clip';
import { planMixtape } from '../../packages/client/src/lib/plan-mixtape';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const ringtone = planClip(
  { kind: 'ringtone', startSec: 5, endSec: 90, fadeInSec: 0, fadeOutSec: 2, normalise: true },
  180,
);
check('ringtone capped 40s', ringtone.durationSec === 40 && ringtone.capped);
check(
  'filter chain',
  clipFilterChain(ringtone) === 'loudnorm=I=-14:TP=-1:LRA=11,afade=t=out:st=38:d=2',
  clipFilterChain(ringtone) ?? '',
);
check('mp3 encoder', encoderArgs('mp3').join(' ') === '-c:a libmp3lame -b:a 320k');

const tracks = [
  { title: 'One', artist: 'A', durationSec: 6 },
  { title: 'Two', artist: 'B', durationSec: 6 },
  { title: 'Three', artist: 'C', durationSec: 6 },
];
const plan = planMixtape(tracks, { crossfadeSec: 2, normalise: false });
check('mixtape chapters overlap', plan.chapters[1]?.startSec === 4 && plan.totalSec === 14);
check('cue index', mixtapeCueSheet(plan, 'Mix', 'mix.mp3').includes('INDEX 01 00:04:00'));

async function run(command: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, stdout, stderr };
}

const dir = await mkdtemp(path.join(tmpdir(), 'music-creation-'));
try {
  const sources: string[] = [];
  for (const [index, freq] of [440, 554, 659].entries()) {
    const file = path.join(dir, `tone${index}.wav`);
    const made = await run([
      'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freq}:duration=6`,
      '-c:a',
      'pcm_s16le',
      file,
    ]);
    if (made.code !== 0) throw new Error(made.stderr);
    sources.push(file);
  }

  // Ringtone render: 2s window, fades + loudnorm, mp3 out.
  const clipPlan = planClip(
    { kind: 'ringtone', startSec: 1, endSec: 3, fadeInSec: 0.5, fadeOutSec: 0.5, normalise: true },
    6,
  );
  const clipFile = path.join(dir, 'ringtone.mp3');
  const clipRender = await run([
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(clipPlan.startSec),
    '-t',
    String(clipPlan.durationSec),
    '-i',
    sources[0] as string,
    '-vn',
    '-af',
    clipFilterChain(clipPlan) as string,
    ...encoderArgs('mp3', 192),
    clipFile,
  ]);
  check('ringtone render', clipRender.code === 0, clipRender.stderr.slice(-200));
  const clipProbe = await run([
    'ffprobe',
    '-v',
    'quiet',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    clipFile,
  ]);
  const clipDuration = Number.parseFloat(clipProbe.stdout);
  check('ringtone duration ~2s', clipDuration > 1.8 && clipDuration < 2.3, String(clipDuration));

  // Mixtape render with crossfades + embedded chapters.
  const metadataFile = path.join(dir, 'mix.ffmetadata');
  await writeFile(metadataFile, mixtapeFfmetadata(plan, 'Smoke Mix'));
  const mixFile = path.join(dir, 'mix.m4a');
  const mixRender = await run([
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    ...sources.flatMap((file) => ['-i', file]),
    '-i',
    metadataFile,
    '-filter_complex',
    plan.filterComplex,
    '-map',
    '[out]',
    '-map_metadata',
    '3',
    ...encoderArgs('m4a', 192),
    mixFile,
  ]);
  check('mixtape render', mixRender.code === 0, mixRender.stderr.slice(-200));
  const mixProbe = await run([
    'ffprobe',
    '-v',
    'quiet',
    '-show_chapters',
    '-show_entries',
    'format=duration',
    '-of',
    'json',
    mixFile,
  ]);
  const probed = JSON.parse(mixProbe.stdout) as {
    chapters?: Array<{ start_time: string; tags?: { title?: string } }>;
    format?: { duration?: string };
  };
  check(
    'mixtape chapters embedded',
    probed.chapters?.length === 3 && probed.chapters[1]?.tags?.title === 'B - Two',
    JSON.stringify(probed.chapters?.map((chapter) => chapter.tags?.title)),
  );
  check(
    'mixtape chapter start ~4s',
    Math.abs(Number(probed.chapters?.[1]?.start_time) - 4) < 0.2,
    probed.chapters?.[1]?.start_time,
  );
  const mixDuration = Number.parseFloat(probed.format?.duration ?? '0');
  check('mixtape duration ~14s', mixDuration > 13.5 && mixDuration < 14.6, String(mixDuration));
} finally {
  await rm(dir, { recursive: true, force: true });
}

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of ['clipExport', 'convertTrack', 'mixtapeExport'])
  check(`procedure music.${name}`, procedures.includes(name));

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-creation-smoke all ok');
