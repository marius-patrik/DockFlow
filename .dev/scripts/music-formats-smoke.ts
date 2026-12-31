/**
 * Music slice 28 smoke: format catalogue/classification/badges,
 * transcode plans, adaptive quality, CUE parsing, a real ffmpeg
 * profile transcode + ffprobe chapter read on a generated fixture,
 * and procedure presence in the router composition (auto-MCP).
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adaptiveProfile } from '../../packages/client/src/lib/adaptive-profile';
import { classifyAudioFormat } from '../../packages/client/src/lib/classify-audio-format';
import { AUDIO_FORMATS, TRANSCODE_PROFILES } from '../../packages/client/src/lib/music-formats';
import { parseCueSheet } from '../../packages/client/src/lib/music-formats-parse-cue-sheet';
import { normaliseChapters } from '../../packages/client/src/lib/normalise-chapters';
import { qualityBadge } from '../../packages/client/src/lib/quality-badge';
import { transcodeProfileFile } from '../../packages/server/src/music-formats';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

check('catalogue populated', AUDIO_FORMATS.length >= 19, `${AUDIO_FORMATS.length} formats`);
check('profiles populated', TRANSCODE_PROFILES.length === 16);
check('alac disambiguated by codec', classifyAudioFormat({ codec: 'alac' })?.id === 'alac');
check(
  'hi-res badge',
  qualityBadge({ formatId: 'flac', bitDepth: 24, sampleRateHz: 192000 }).kind === 'hi-res-lossless',
);
check('adaptive 3g', adaptiveProfile({ effectiveType: '3g' }).profileId === 'opus-128');
const cue = parseCueSheet(
  'FILE "a.flac" WAVE\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\n TRACK 02 AUDIO\n  INDEX 01 02:00:00',
);
check('cue virtual tracks', cue.tracks.length === 2 && cue.tracks[0]?.endMs === 120_000);

// Real ffmpeg: generate a chaptered M4A, transcode to opus-128,
// probe the result back.
const dir = await mkdtemp(join(tmpdir(), 'dockflow-music-formats-'));
try {
  const source = join(dir, 'fixture.m4a');
  const metadata = join(dir, 'meta.txt');
  await Bun.write(
    metadata,
    ';FFMETADATA1\ntitle=Fixture\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=1000\ntitle=Intro\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=1000\nEND=2000\ntitle=Main\n',
  );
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
      'sine=frequency=440:sample_rate=48000:duration=2',
      '-i',
      metadata,
      '-map_metadata',
      '1',
      '-c:a',
      'aac',
      source,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  check('fixture generated', (await gen.exited) === 0);
  const rendered = await transcodeProfileFile(source, 'opus-128');
  const renderedFile = Bun.file(rendered);
  check('opus-128 transcode rendered', (await renderedFile.exists()) && renderedFile.size > 0);
  const probe = Bun.spawn(
    [
      process.env.DOCKFLOW_FFPROBE ?? 'ffprobe',
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_streams',
      '-show_chapters',
      source,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const probeJson = JSON.parse(await new Response(probe.stdout).text()) as {
    streams?: Array<{ codec_name?: string; sample_rate?: string }>;
    chapters?: unknown;
  };
  await probe.exited;
  check('ffprobe codec aac', probeJson.streams?.[0]?.codec_name === 'aac');
  const chapters = normaliseChapters(probeJson.chapters);
  check('chapters read back', chapters.length === 2 && chapters[1]?.title === 'Main');
} finally {
  await rm(dir, { recursive: true, force: true });
}

const router = await readFile(join(import.meta.dir, '../../packages/server/src/music.ts'), 'utf8');
check('procedures in router (auto-MCP)', router.includes('musicFormatProcedures'));
const stream = await readFile(
  join(import.meta.dir, '../../packages/server/src/music/handle-music-stream.ts'),
  'utf8',
);
check('stream profile downloads wired', stream.includes("searchParams.get('profile')"));

console.log(failures === 0 ? 'music-formats smoke: all ok' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
