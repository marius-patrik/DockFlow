/**
 * Video slice 1 smoke: generate an MKV (H.264 + AAC + ASS subtitles)
 * with ffmpeg, probe it, verify the pipeline decision matrix
 * (direct/remux/audio-transcode/transcode), segment it to HLS fMP4
 * through the real server path, and convert ASS -> WebVTT.
 */
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { decidePipeline, ensureSegments, probeFile } from '../src/server/video';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures++;
}

const dir = path.join(process.cwd(), 'data', 'video-smoke');
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
const assPath = path.join(dir, 'subs.ass');
await Bun.write(
  assPath,
  `[Script Info]\nTitle: smoke\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,10,10,10,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.50,0:00:02.50,Default,,0,0,0,,{\\pos(320,240)}Hello Yzomandias\n`,
);
const mkvPath = path.join(dir, 'smoke.mkv');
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
    'testsrc2=size=640x360:rate=30:duration=4',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=4',
    '-i',
    assPath,
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-map',
    '2:s',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-c:s',
    'ass',
    '-metadata',
    'title=Smoke Video',
    mkvPath,
  ],
  { stdout: 'pipe', stderr: 'pipe' },
);
check('ffmpeg generates MKV fixture', (await gen.exited) === 0);

const probe = await probeFile(mkvPath);
check('probe container matroska', probe.container.includes('matroska'));
check('probe duration ~4s', Math.abs((probe.durationSec ?? 0) - 4) < 0.5);
check(
  'probe video h264 640x360',
  probe.streams.some((s) => s.kind === 'video' && s.codec === 'h264' && s.width === 640),
);
check(
  'probe audio aac',
  probe.streams.some((s) => s.kind === 'audio' && s.codec === 'aac'),
);
check(
  'probe subtitle ass',
  probe.streams.some((s) => s.kind === 'subtitle' && s.codec === 'ass'),
);

const caps = {
  h264: true,
  hevc: false,
  vp9: true,
  av1: false,
  aac: true,
  opus: true,
  mp3: true,
  flac: false,
  mp4Container: true,
  webmContainer: true,
};
check('mkv h264/aac -> remux', decidePipeline(probe, caps).kind === 'remux');
check(
  'mp4 h264/aac -> direct',
  decidePipeline({ ...probe, container: 'mov,mp4,m4a', extension: '.mp4' }, caps).kind === 'direct',
);
check(
  'no aac -> audio-transcode',
  decidePipeline(probe, { ...caps, aac: false }).kind === 'audio-transcode',
);
check('no h264 -> transcode', decidePipeline(probe, { ...caps, h264: false }).kind === 'transcode');

const outDir = await ensureSegments({
  id: 'smoke',
  userId: 'smoke',
  absPath: mkvPath,
  relPath: 'data/video-smoke/smoke.mkv',
  probe,
  pipeline: 'remux',
  reason: 'smoke',
  cacheKey: `smoke-${Date.now()}`,
  positionSec: 0,
  createdAt: Date.now(),
} as never);
const playlist = await Bun.file(path.join(outDir, 'index.m3u8')).text();
check(
  'HLS playlist has init + segment',
  playlist.includes('init.mp4') && playlist.includes('seg00000.m4s'),
);
check('HLS init segment exists', await Bun.file(path.join(outDir, 'init.mp4')).exists());
check(
  'HLS media segment non-empty',
  (await Bun.file(path.join(outDir, 'seg00000.m4s')).arrayBuffer()).byteLength > 1000,
);

const subIndex = probe.streams.find((s) => s.kind === 'subtitle')?.index ?? 2;
const vttPath = path.join(dir, 'out.vtt');
const convert = Bun.spawn(
  [
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    mkvPath,
    '-map',
    `0:${subIndex}`,
    '-c:s',
    'webvtt',
    vttPath,
  ],
  { stdout: 'pipe', stderr: 'pipe' },
);
check('ASS -> WebVTT converts', (await convert.exited) === 0);
check('WebVTT carries cue text', (await Bun.file(vttPath).text()).includes('Hello Yzomandias'));

await rm(dir, { recursive: true, force: true });
console.log(failures === 0 ? 'video smoke: all ok' : `video smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
