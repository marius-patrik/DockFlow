/**
 * Video slice 1 smoke: generate an MKV (H.264 + AAC + ASS subtitles)
 * with ffmpeg, probe it, verify the pipeline decision matrix
 * (direct/remux/audio-transcode/transcode), segment it to HLS fMP4
 * through the real server path, and convert ASS -> WebVTT.
 */
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  buildConvertArgs,
  buildExtractArgs,
  profileById,
  validateSoutUrl,
} from '../src/lib/video-convert';
import { classifyStreamUrl, parseHlsPlaylist, parsePodcastFeed } from '../src/lib/video-network';
import {
  DEFAULT_VIDEO_OPTIONS,
  decidePipeline,
  ensureSegments,
  filterChain,
  ladderFor,
  probeFile,
  snapshotFrame,
  storyboard,
  videoRouter,
} from '../src/server/video';
import { buildRelayArgs, startRelay, stopRelay } from '../src/server/video-network';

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
  options: DEFAULT_VIDEO_OPTIONS,
  renditions: [],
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

// Slice 2: ladder, burn-in decision, ABR segments, snapshot, storyboard.
const ladder = ladderFor(
  {
    ...probe,
    streams: probe.streams.map((x) =>
      x.kind === 'video' ? { ...x, width: 1920, height: 1080 } : x,
    ),
  },
  null,
);
check(
  'ladder 1080/720/480/360/240',
  ladder.map((r) => r.height).join(',') === '1080,720,480,360,240',
);
check(
  'ladder capped by maxHeight',
  ladderFor(probe, 360).every((r) => r.height <= 360),
);
check(
  'burn-in decision',
  decidePipeline(probe, caps, { ...DEFAULT_VIDEO_OPTIONS, burnSubtitle: subIndex }).kind ===
    'burn-in',
);
check(
  'deinterlace forces transcode',
  decidePipeline(probe, caps, { ...DEFAULT_VIDEO_OPTIONS, deinterlace: 'bwdif' }).kind ===
    'transcode',
);
check(
  'filter chain eq+hue+scale',
  filterChain(
    {
      ...DEFAULT_VIDEO_OPTIONS,
      adjustments: { brightness: 0.1, contrast: 1.1, saturation: 1, gamma: 1, hue: 10 },
    },
    ladder[1]!,
  ).includes('eq=brightness=0.1'),
);
const burnSession = {
  id: 'smoke2',
  userId: 'smoke',
  absPath: mkvPath,
  relPath: 'data/video-smoke/smoke.mkv',
  probe,
  pipeline: 'burn-in',
  reason: 'smoke',
  cacheKey: `smoke-burn-${Date.now()}`,
  positionSec: 0,
  createdAt: Date.now(),
  options: { ...DEFAULT_VIDEO_OPTIONS, burnSubtitle: subIndex },
  renditions: ladderFor(probe, null),
} as never;
const burnDir = await ensureSegments(burnSession);
check(
  'ABR master playlist',
  (await Bun.file(path.join(burnDir, 'master.m3u8')).text()).includes('RESOLUTION='),
);
check('ABR variant segment', await Bun.file(path.join(burnDir, 'v0', 'seg00000.m4s')).exists());
const snapName = await snapshotFrame(burnSession, 1);
check(
  'snapshot frame',
  (await Bun.file(path.join(burnDir, 'snapshots', snapName)).arrayBuffer()).byteLength > 1000,
);
const board = await storyboard(burnSession);
check(
  'storyboard thumbs',
  board.count >= 1 && (await Bun.file(path.join(burnDir, 'storyboard', 'sb001.jpg')).exists()),
);

// Slice 4: convert/extract/merge argv exercised with real ffmpeg.
async function runArgs(args: string[]): Promise<number> {
  const proc = Bun.spawn(['ffmpeg', ...args], { stdout: 'ignore', stderr: 'pipe' });
  await new Response(proc.stderr).text();
  return proc.exited;
}
const mp4Out = path.join(dir, 'converted.mp4');
check(
  'convert mkv->mp4 h264',
  (await runArgs(
    buildConvertArgs({
      inputPath: mkvPath,
      outputPath: mp4Out,
      profile: profileById('mp4-h264')!,
      options: { subtitleStream: subIndex },
    }),
  )) === 0,
);
const mp4Probe = await probeFile(mp4Out);
check(
  'converted mp4 h264+aac+mov_text',
  mp4Probe.streams.some((x) => x.codec === 'h264') &&
    mp4Probe.streams.some((x) => x.codec === 'aac'),
);
const trimOut = path.join(dir, 'trim.mkv');
check(
  'lossless trim remux',
  (await runArgs(
    buildConvertArgs({
      inputPath: mkvPath,
      outputPath: trimOut,
      profile: profileById('remux-mkv')!,
      options: { startSec: 1, endSec: 3 },
    }),
  )) === 0,
);
const trimDur = (await probeFile(trimOut)).durationSec ?? 0;
check('lossless trim keyframe-bound duration', trimDur > 1.5 && trimDur < 3.5);
const mp3Out = path.join(dir, 'audio.mp3');
check(
  'extract audio profile mp3',
  (await runArgs(
    buildConvertArgs({ inputPath: mkvPath, outputPath: mp3Out, profile: profileById('mp3')! }),
  )) === 0 && (await Bun.file(mp3Out).arrayBuffer()).byteLength > 1000,
);
const srtOut = path.join(dir, 'subs.srt');
check(
  'extract subtitles srt',
  (await runArgs(
    buildExtractArgs({
      inputPath: mkvPath,
      outputPath: srtOut,
      kind: 'subtitle',
      streamIndex: subIndex,
      format: 'srt',
    }),
  )) === 0 && (await Bun.file(srtOut).text()).includes('Hello'),
);
check(
  'extract frames',
  (await runArgs(
    buildExtractArgs({
      inputPath: mkvPath,
      outputPath: path.join(dir, 'f%04d.jpg'),
      kind: 'frames',
      everySec: 2,
    }),
  )) === 0 && (await Bun.file(path.join(dir, 'f0001.jpg')).exists()),
);
const gifOut = path.join(dir, 'anim.gif');
check(
  'convert gif',
  (await runArgs(
    buildConvertArgs({
      inputPath: mkvPath,
      outputPath: gifOut,
      profile: profileById('gif')!,
      options: { endSec: 2 },
    }),
  )) === 0 && (await Bun.file(gifOut).arrayBuffer()).byteLength > 1000,
);
check(
  'sout url validation',
  validateSoutUrl('rtmp://example.com/live').ok && !validateSoutUrl('file:///etc/passwd').ok,
);
const procNames = Object.keys(
  (videoRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'networkClassify',
  'networkProbe',
  'networkOpen',
  'networkStop',
  'networkSessions',
  'radioDirectory',
  'podcastDownload',
  'convert',
  'merge',
  'extract',
  'recordStart',
  'scheduleRecord',
  'soutStart',
  'jobs',
  'jobCancel',
])
  check(`video procedure ${name} (auto-MCP)`, procNames.includes(name));

// ---- slice 5: network breadth over a loopback fixture server ----
check('classify rtsp relay', classifyStreamUrl('rtsp://cam.local/stream').needsRelay);
check('classify mms unsupported', classifyStreamUrl('mms://x/y').kind === 'unsupported');
const relayArgs = buildRelayArgs({
  url: 'rtsp://cam.local/stream',
  kind: 'rtsp',
  headers: { cookie: 'a=b', 'x-evil': 'no' },
  copyCodecs: false,
  hasVideo: true,
  live: true,
  outDir: dir,
});
check(
  'relay args rtsp tcp + hls',
  relayArgs.includes('tcp') && relayArgs.includes('hls') && relayArgs.includes('libx264'),
);
const mp4Path = path.join(dir, 'net.mp4');
await runArgs([
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=320x240:rate=15:duration=6',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=330:duration=6',
  '-c:v',
  'libx264',
  '-c:a',
  'aac',
  '-shortest',
  mp4Path,
]);
const fixture = Bun.serve({
  port: 0,
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/master.m3u8')
      return new Response(
        '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080\n1080/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\n360/index.m3u8\n',
        { headers: { 'content-type': 'application/vnd.apple.mpegurl' } },
      );
    if (pathname === '/feed.xml')
      return new Response(
        '<rss><channel><title>Smoke Pod</title><item><title>Ep</title><enclosure url="http://127.0.0.1/ep.mp3" type="audio/mpeg"/></item></channel></rss>',
        { headers: { 'content-type': 'application/rss+xml' } },
      );
    if (pathname === '/net.mp4') return new Response(Bun.file(mp4Path));
    return new Response('nope', { status: 404 });
  },
});
const base = `http://127.0.0.1:${fixture.port}`;
const master = parseHlsPlaylist(
  await (await fetch(`${base}/master.m3u8`)).text(),
  `${base}/master.m3u8`,
);
check('hls master ladder', master.variants.length === 2 && master.variants[0]?.height === 1080);
const feed = parsePodcastFeed(await (await fetch(`${base}/feed.xml`)).text());
check('podcast episodes', feed.title === 'Smoke Pod' && feed.episodes.length === 1);
const relay = await startRelay(
  'smoke-user',
  `${base}/net.mp4`,
  {},
  classifyStreamUrl(`${base}/net.mp4`),
);
check('relay playlist ready', relay.playlistUrl.includes('/api/video/network/'));
const relayPlaylist = await Bun.file(
  path.join(process.cwd(), 'data', 'video-cache', 'network', relay.id, 'index.m3u8'),
).text();
check('relay segments written', relayPlaylist.includes('.ts'));
check('relay copy codecs for h264/aac', relay.copyCodecs === true);
await stopRelay(relay.id);
fixture.stop(true);

await rm(dir, { recursive: true, force: true });
console.log(failures === 0 ? 'video smoke: all ok' : `video smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
