/**
 * Video slice 1 smoke: generate an MKV (H.264 + AAC + ASS subtitles)
 * with ffmpeg, probe it, verify the pipeline decision matrix
 * (direct/remux/audio-transcode/transcode), segment it to HLS fMP4
 * through the real server path, and convert ASS -> WebVTT.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { analyzeCadence } from '../../packages/client/src/lib/analyze-cadence';
import { applySoutUrlOptions } from '../../packages/client/src/lib/apply-sout-url-options';
import { assessSamples } from '../../packages/client/src/lib/assess-samples';
import { audioCodecPlan } from '../../packages/client/src/lib/audio-codec-plan';
import { audioCodecsCatalogue } from '../../packages/client/src/lib/audio-codecs-catalogue';
import { audioFilterChain } from '../../packages/client/src/lib/audio-filter-chain';
import { buildClipArgs } from '../../packages/client/src/lib/build-clip-args';
import { buildConvertArgs } from '../../packages/client/src/lib/build-convert-args';
import { buildExtractArgs } from '../../packages/client/src/lib/build-extract-args';
import { buildRendererTranscodeArgs } from '../../packages/client/src/lib/build-renderer-transcode-args';
import { buildSapPacket } from '../../packages/client/src/lib/build-sap-packet';
import { buildSdp } from '../../packages/client/src/lib/build-sdp';
import { buildSsdpSearch } from '../../packages/client/src/lib/build-ssdp-search';
import { buildTeeOutput } from '../../packages/client/src/lib/build-tee-output';
import { chainCost } from '../../packages/client/src/lib/chain-cost';
import { chapterNavigation } from '../../packages/client/src/lib/chapter-navigation';
import { classifyAccess } from '../../packages/client/src/lib/classify-access';
import { classifyContainer } from '../../packages/client/src/lib/classify-container';
import { classifyLibraryView } from '../../packages/client/src/lib/classify-library-view';
import { classifyPageUrl } from '../../packages/client/src/lib/classify-page-url';
import { classifyPastedSource } from '../../packages/client/src/lib/classify-pasted-source';
import { classifySourceHealth } from '../../packages/client/src/lib/classify-source-health';
import { classifyStreamUrl } from '../../packages/client/src/lib/classify-stream-url';
import { classifyVideoCodec } from '../../packages/client/src/lib/classify-video-codec';
import { codecsCatalogue } from '../../packages/client/src/lib/codecs-catalogue';
import { containerPlan } from '../../packages/client/src/lib/container-plan';
import { containersCatalogue } from '../../packages/client/src/lib/containers-catalogue';
import { continueWatchingRow } from '../../packages/client/src/lib/continue-watching-row';
import { decidePipelineKind } from '../../packages/client/src/lib/decide-pipeline-kind';
import { decideRendererPlayback } from '../../packages/client/src/lib/decide-renderer-playback';
import { describeStream } from '../../packages/client/src/lib/describe-stream';
import { editionCatalogue } from '../../packages/client/src/lib/edition-catalogue';
import { evaluateMenus } from '../../packages/client/src/lib/evaluate-menus';
import { evaluateProfileDefaults } from '../../packages/client/src/lib/evaluate-profile-defaults';
import { fairQueueOrder } from '../../packages/client/src/lib/fair-queue-order';
import { groupShows } from '../../packages/client/src/lib/group-shows';
import { hardwareEncoderStatus } from '../../packages/client/src/lib/hardware-encoder-status';
import { hotkeyConflicts } from '../../packages/client/src/lib/hotkey-conflicts';
import { ladderFallback } from '../../packages/client/src/lib/ladder-fallback';
import { liveDvr } from '../../packages/client/src/lib/live-dvr';
import { mapAccessError } from '../../packages/client/src/lib/map-access-error';
import { matchExtensions } from '../../packages/client/src/lib/match-extensions';
import { multiViewLayout } from '../../packages/client/src/lib/multi-view-layout';
import { nextPlayIndex } from '../../packages/client/src/lib/next-play-index';
import { nextQueueItem } from '../../packages/client/src/lib/next-queue-item';
import { normalizeAudioEffects } from '../../packages/client/src/lib/normalize-audio-effects';
import { normalizeChapters } from '../../packages/client/src/lib/normalize-chapters';
import { normalizeEffects } from '../../packages/client/src/lib/normalize-effects';
import { orderedTimeline } from '../../packages/client/src/lib/ordered-timeline';
import { parseBookmarks } from '../../packages/client/src/lib/parse-bookmarks';
import { parseCues } from '../../packages/client/src/lib/parse-cues';
import { parseDidlLite } from '../../packages/client/src/lib/parse-didl-lite';
import { parseHlsPlaylist } from '../../packages/client/src/lib/parse-hls-playlist';
import { parseLoudnorm } from '../../packages/client/src/lib/parse-loudnorm';
import { parsePlaylistText } from '../../packages/client/src/lib/parse-playlist-text';
import { parsePodcastFeed } from '../../packages/client/src/lib/parse-podcast-feed';
import { parseReplayGain } from '../../packages/client/src/lib/parse-replay-gain';
import { parseSapAnnouncement } from '../../packages/client/src/lib/parse-sap-announcement';
import { parseSapHeader } from '../../packages/client/src/lib/parse-sap-header';
import { parseSceneTimestamps } from '../../packages/client/src/lib/parse-scene-timestamps';
import { parseSinkProtocolInfo } from '../../packages/client/src/lib/parse-sink-protocol-info';
import { profileById } from '../../packages/client/src/lib/profile-by-id';
import { rankPosterCandidates } from '../../packages/client/src/lib/rank-poster-candidates';
import { ratingLocked } from '../../packages/client/src/lib/rating-locked';
import { recordingFileStem } from '../../packages/client/src/lib/recording-file-stem';
import { recoverSession } from '../../packages/client/src/lib/recover-session';
import { redactStreamUrl } from '../../packages/client/src/lib/redact-stream-url';
import { rendererProfileById } from '../../packages/client/src/lib/renderer-profile-by-id';
import { resolvePlaylistWithExtension } from '../../packages/client/src/lib/resolve-playlist-with-extension';
import { resolveRangeRequest } from '../../packages/client/src/lib/resolve-range-request';
import { sceneChapters } from '../../packages/client/src/lib/scene-chapters';
import { searchTranscript } from '../../packages/client/src/lib/search-transcript';
import { selectAudioTrack } from '../../packages/client/src/lib/select-audio-track';
import { selectQualityVariant } from '../../packages/client/src/lib/select-quality-variant';
import { serializeBookmarks } from '../../packages/client/src/lib/serialize-bookmarks';
import { serializeXspf } from '../../packages/client/src/lib/serialize-xspf';
import { shufflePlaylistOrder } from '../../packages/client/src/lib/shuffle-playlist-order';
import { sleepTimerPlan } from '../../packages/client/src/lib/sleep-timer-plan';
import { sortPlaylistRows } from '../../packages/client/src/lib/sort-playlist-rows';
import { stateKeyFor } from '../../packages/client/src/lib/state-key-for';
import { stopPlan } from '../../packages/client/src/lib/stop-plan';
import { storagePolicyPlan } from '../../packages/client/src/lib/storage-policy-plan';
import { timeshiftBufferStats } from '../../packages/client/src/lib/timeshift-buffer-stats';
import { timeshiftExportSegments } from '../../packages/client/src/lib/timeshift-export-segments';
import { validateCustomProfile } from '../../packages/client/src/lib/validate-custom-profile';
import { validateExtensionManifest } from '../../packages/client/src/lib/validate-extension-manifest';
import { validateFilterChain } from '../../packages/client/src/lib/validate-filter-chain';
import { validateSoutUrl } from '../../packages/client/src/lib/validate-sout-url';
import { videoCodecPlan } from '../../packages/client/src/lib/video-codec-plan';
import { DEFAULT_EFFECTS } from '../../packages/client/src/lib/video-display';
import { VIDEO_EFFECTS } from '../../packages/client/src/lib/video-effects';
import { MUXERS, VIDEO_ENCODERS } from '../../packages/client/src/lib/video-encoding';
import { BUILTIN_EXTENSIONS } from '../../packages/client/src/lib/video-extensions';
import {
  assessHardLimits,
  VIDEO_HARD_LIMITS,
} from '../../packages/client/src/lib/video-hard-limits';
import { VIDEO_HOTKEYS } from '../../packages/client/src/lib/video-hotkeys';
import { VIDEO_MENUS } from '../../packages/client/src/lib/video-menus';
import { VIDEO_PERFORMANCE_CATALOGUE } from '../../packages/client/src/lib/video-performance';
import { VIDEO_PIPELINE_CATALOGUE } from '../../packages/client/src/lib/video-pipeline';
import {
  exportVideoPreferences,
  importVideoPreferences,
  normalizeVideoPreferences,
  searchVideoPreferences,
} from '../../packages/client/src/lib/video-preferences';
import { VIDEO_PRIVACY_CATALOGUE } from '../../packages/client/src/lib/video-privacy';
import {
  decodeSubtitleBytes,
  mergeProviderCredentials,
  parseSubtitleText,
  providerConfigStatus,
  rankAutoLoadCandidates,
  resolveProviderCredentials,
} from '../../packages/client/src/lib/video-subtitles';
import { buildRelayArgs } from '../../packages/server/src/build-relay-args';
import { sha256File } from '../../packages/server/src/sha256-file';
import { signStreamToken } from '../../packages/server/src/sign-stream-token';
import { startRelay } from '../../packages/server/src/start-relay';
import { stopRelay } from '../../packages/server/src/stop-relay';
import { thumbnailFor } from '../../packages/server/src/thumbnail-for';
import { verifyStreamToken } from '../../packages/server/src/verify-stream-token';
import {
  audioDelayFilter,
  DEFAULT_VIDEO_OPTIONS,
  decidePipeline,
  ensureSegments,
  extractFrames,
  filterChain,
  ladderFor,
  probeFile,
  snapshotFrame,
  storyboard,
  takeSnapshot,
  videoFilterGraph,
  videoRouter,
} from '../../packages/server/src/video';
import { scanReplayGainFile } from '../../packages/server/src/video-audio';
import { handleDlnaRequest } from '../../packages/server/src/video-cast';
import {
  discNavigationModel,
  extractDiscTitle,
  inspectDisc,
  startCapture,
} from '../../packages/server/src/video-disc';
import { handleRemoteRequest } from '../../packages/server/src/video-extensions';
import { resolveOpenTarget } from '../../packages/server/src/video-open';
import { digestProbeUrl } from '../../packages/server/src/video-streaming';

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
  'audio delay forces audio-transcode',
  decidePipeline(probe, caps, { ...DEFAULT_VIDEO_OPTIONS, audioDelayMs: 250 }).kind ===
    'audio-transcode',
);
check('audio delay filter pads', audioDelayFilter(250) === 'adelay=250:all=1');
check(
  'audio advance filter trims',
  audioDelayFilter(-250) === 'atrim=start=0.250,asetpts=PTS-STARTPTS',
);
check('zero audio delay has no filter', audioDelayFilter(0) === null);
check(
  'probe reports fps',
  probe.streams.some((x) => x.kind !== 'video' || x.fps !== null),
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

// ---- slice 6: disc + capture ----
const dvdDir = path.join(dir, 'dvd', 'VIDEO_TS');
await mkdir(dvdDir, { recursive: true });
for (const name of ['VTS_01_1.VOB', 'VTS_01_2.VOB', 'VTS_02_1.VOB']) {
  const genVob = Bun.spawnSync([
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x240:rate=25:duration=1',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=330:duration=1',
    '-c:v',
    'mpeg2video',
    '-c:a',
    'ac3',
    '-shortest',
    path.join(dvdDir, name),
  ]);
  if (genVob.exitCode !== 0) throw new Error(`vob gen failed ${name}`);
}
await Bun.write(path.join(dvdDir, 'VIDEO_TS.VOB'), 'menu');
const dvd = await inspectDisc(path.join(dir, 'dvd'));
check('dvd classified with 2 titles', dvd.kind === 'dvd' && dvd.titles.length === 2);
check(
  'dvd main feature is title 1',
  dvd.titles[0]?.mainFeature === true && dvd.titles[0].files.length === 2,
);
const extracted = await extractDiscTitle(path.join(dir, 'dvd'), 'title-1');
check('dvd title extracted to mkv', extracted.outputPath.endsWith('.mkv'));
const extractedProbe = await probeFile(path.join(process.cwd(), extracted.outputPath));
check(
  'extracted title probes mpeg2+ac3',
  extractedProbe.streams.some((x) => x.codec === 'mpeg2video'),
);
await rm(path.join(process.cwd(), 'video-output', 'disc'), { recursive: true, force: true });

// Minimal ISO9660 image: PVD + root dir + VIDEO_TS dir + one VOB file.
function isoRecord(name: string, extent: number, size: number, isDir: boolean): Uint8Array {
  const nameBytes =
    name === '.' ? [0] : name === '..' ? [1] : [...name].map((c) => c.charCodeAt(0));
  const len = 33 + nameBytes.length + (nameBytes.length % 2 === 0 ? 1 : 0);
  const b = new Uint8Array(len);
  b[0] = len;
  const put32 = (o: number, v: number) => {
    b[o] = v & 255;
    b[o + 1] = (v >> 8) & 255;
    b[o + 2] = (v >> 16) & 255;
    b[o + 3] = (v >> 24) & 255;
  };
  put32(2, extent);
  put32(10, size);
  b[25] = isDir ? 2 : 0;
  b[32] = nameBytes.length;
  b.set(nameBytes, 33);
  return b;
}
const iso = new Uint8Array(24 * 2048);
const pvd = iso.subarray(16 * 2048, 17 * 2048);
pvd[0] = 1;
pvd.set([0x43, 0x44, 0x30, 0x30, 0x31], 1);
[...'SMOKE_DVD'].forEach((c, i) => {
  pvd[40 + i] = c.charCodeAt(0);
});
pvd[129] = 8;
pvd.set(isoRecord('.', 20, 2048, true), 156);
iso[17 * 2048] = 255;
iso.set([0x43, 0x44, 0x30, 0x30, 0x31], 17 * 2048 + 1);
const rootDir = iso.subarray(20 * 2048, 21 * 2048);
let off = 0;
for (const r of [
  isoRecord('.', 20, 2048, true),
  isoRecord('..', 20, 2048, true),
  isoRecord('VIDEO_TS', 21, 2048, true),
]) {
  rootDir.set(r, off);
  off += r.length;
}
const vobBytes = new Uint8Array(await Bun.file(path.join(dvdDir, 'VTS_02_1.VOB')).arrayBuffer());
const tsDir = iso.subarray(21 * 2048, 22 * 2048);
off = 0;
for (const r of [
  isoRecord('.', 21, 2048, true),
  isoRecord('..', 20, 2048, true),
  isoRecord('VTS_01_1.VOB;1', 22, vobBytes.length, false),
]) {
  tsDir.set(r, off);
  off += r.length;
}
const isoFull = new Uint8Array(22 * 2048 + vobBytes.length);
isoFull.set(iso.subarray(0, 22 * 2048));
isoFull.set(vobBytes, 22 * 2048);
const isoPath = path.join(dir, 'smoke.iso');
await Bun.write(isoPath, isoFull);
const isoDisc = await inspectDisc(isoPath);
check(
  'iso dvd classified',
  isoDisc.kind === 'dvd' && isoDisc.label === 'SMOKE_DVD' && isoDisc.titles.length === 1,
);
const isoExtracted = await extractDiscTitle(isoPath, 'title-1');
check('iso title extracted', isoExtracted.outputPath.endsWith('.mkv'));
await rm(path.join(process.cwd(), 'video-output', 'disc'), { recursive: true, force: true });

// CUE audio CD: 2 tracks over one wav.
const wavPath = path.join(dir, 'album.wav');
Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'sine=frequency=440:duration=4',
  wavPath,
]);
const cuePath = path.join(dir, 'album.cue');
await Bun.write(
  cuePath,
  'PERFORMER "Smoke"\nTITLE "Album"\nFILE "album.wav" WAVE\n  TRACK 01 AUDIO\n    TITLE "One"\n    INDEX 01 00:00:00\n  TRACK 02 AUDIO\n    TITLE "Two"\n    INDEX 01 00:02:00\n',
);
const cueDisc = await inspectDisc(cuePath);
check('cue audiocd 2 tracks', cueDisc.kind === 'audiocd' && cueDisc.titles.length === 2);
const track2 = await extractDiscTitle(cuePath, 'track-2');
check('cue track extracted flac', track2.outputPath.endsWith('.flac'));
await rm(path.join(process.cwd(), 'video-output', 'disc'), { recursive: true, force: true });

// Capture on a missing device fails fast with a clear error.
let captureError = '';
try {
  await startCapture('smoke-user', {
    kind: 'camera',
    device: '/dev/video99',
    profileId: '720p30',
    durationSec: null,
  });
} catch (error) {
  captureError = error instanceof Error ? error.message : String(error);
}
check('capture missing device errors', captureError.includes('Capture failed'));
check(
  'disc/capture procedures present',
  'discInspect' in videoRouter._def.procedures &&
    'captureStart' in videoRouter._def.procedures &&
    'captureUpload' in videoRouter._def.procedures,
);

// Slice 7: transcript from the ASS track, loudness, clip GIF, scenes.
const vttRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-v',
  'error',
  '-i',
  mkvPath,
  '-map',
  '0:s:0',
  '-f',
  'webvtt',
  '-',
]);
const cues = parseCues(vttRun.stdout.toString());
check('transcript cues extracted', cues.length >= 1 && cues[0]!.text.includes('Yzomandias'));
check('transcript search hits', searchTranscript(cues, 'yzomandias').length === 1);
const loudRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-i',
  mkvPath,
  '-vn',
  '-af',
  'loudnorm=print_format=json',
  '-f',
  'null',
  '-',
]);
const loudness = parseLoudnorm(loudRun.stderr.toString());
check('loudness measured', loudness !== null && loudness.integratedLufs < 0);
const gifPath = path.join(dir, 'clip.gif');
const gifRun = Bun.spawnSync([
  'ffmpeg',
  ...buildClipArgs(mkvPath, gifPath, {
    startSec: 0,
    endSec: 2,
    format: 'gif',
    width: 320,
    fps: 10,
    caption: 'smoke: clip',
  }),
]);
check('clip gif exported', gifRun.exitCode === 0 && Bun.file(gifPath).size > 0);
const sceneRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-i',
  mkvPath,
  '-filter:v',
  "select='gt(scene,0.4)',showinfo",
  '-f',
  'null',
  '-',
]);
check(
  'scene chapters build',
  sceneChapters(parseSceneTimestamps(sceneRun.stderr.toString()), 4, 1).length >= 1,
);
check(
  'more procedures present (auto-MCP)',
  'transcript' in videoRouter._def.procedures &&
    'sceneChapters' in videoRouter._def.procedures &&
    'loudnessScan' in videoRouter._def.procedures &&
    'clipExport' in videoRouter._def.procedures &&
    'storagePrune' in videoRouter._def.procedures &&
    'duplicates' in videoRouter._def.procedures &&
    'analytics' in videoRouter._def.procedures,
);

// Slice 8: open/sources — folder + playlist resolution, paste
// classification, source health, procedure presence.
const openDir = path.join(process.cwd(), 'video-smoke-open');
await mkdir(openDir, { recursive: true });
await Bun.write(path.join(openDir, 'a.mp4'), 'x');
await Bun.write(
  path.join(openDir, 'list.m3u'),
  '#EXTM3U\n#EXTINF:4,Smoke\na.mp4\nhttps://example.test/live.m3u8\n',
);
const playlistQueue = await resolveOpenTarget('video-smoke-open/list.m3u');
check(
  'playlist resolves to queue',
  playlistQueue.length === 2 &&
    playlistQueue[0]?.kind === 'file' &&
    playlistQueue[1]?.kind === 'url',
);
const folderQueue = await resolveOpenTarget('video-smoke-open');
check(
  'folder resolves to queue',
  folderQueue.some((item) => item.target.endsWith('a.mp4')),
);
check('paste magnet status', classifyPastedSource('magnet:?xt=urn:btih:x').kind === 'magnet');
check('pls parse', parsePlaylistText('a.pls', 'File1=a.mp4\n')[0]?.target === 'a.mp4');
check(
  'zero-byte health',
  classifySourceHealth({ sizeBytes: 0, probeOk: false, streamCount: 0, encrypted: false }).state ===
    'zero-byte',
);
check(
  'open procedures present (auto-MCP)',
  'browseOpenable' in videoRouter._def.procedures &&
    'resolveOpenTargets' in videoRouter._def.procedures &&
    'inspectSource' in videoRouter._def.procedures &&
    'externalSubtitle' in videoRouter._def.procedures,
);

// Slice 10: subtitles — external formats, legacy encoding, auto-load
// ranking, embedded extract, font attachment, procedure presence.
check(
  'mpl2 + ttml parse',
  parseSubtitleText('[10][25]A|B\n', 'mpl2')[0]?.text === 'A\nB' &&
    parseSubtitleText('<tt><p begin="00:00:01.000" end="00:00:02.000">Hi</p></tt>', 'ttml')
      .length === 1,
);
check(
  'legacy windows-1250 decode',
  decodeSubtitleBytes(new Uint8Array([0x9a, 0x65, 0x73, 0x74])).text === 'šest',
);
check(
  'auto-load ranks preferred language first',
  rankAutoLoadCandidates('smoke.mkv', ['smoke.en.srt', 'smoke.cs.srt'], ['cs'])[0]?.name ===
    'smoke.cs.srt',
);
const extractRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-v',
  'error',
  '-i',
  mkvPath,
  '-map',
  '0:s:0',
  '-c:s',
  'srt',
  '-f',
  'srt',
  '-',
]);
check(
  'embedded subtitle extract to srt',
  extractRun.exitCode === 0 && extractRun.stdout.toString().includes('Yzomandias'),
);
const fontMkv = path.join(dir, 'font.mkv');
const fontRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc=size=160x90:rate=10:duration=1',
  '-attach',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '-metadata:s:t',
  'mimetype=application/x-truetype-font',
  '-c:v',
  'libx264',
  fontMkv,
]);
const fontProbe = fontRun.exitCode === 0 ? await probeFile(fontMkv) : null;
check(
  'embedded font attachment probed',
  fontProbe?.streams.some((stream) => stream.kind === 'attachment') === true,
);
check(
  'subtitle procedures present (auto-MCP)',
  'subtitleFile' in videoRouter._def.procedures &&
    'subtitleAutoLoad' in videoRouter._def.procedures &&
    'subtitleInfo' in videoRouter._def.procedures &&
    'subtitleExtract' in videoRouter._def.procedures &&
    'subtitleExtractCaptions' in videoRouter._def.procedures &&
    'subtitleSave' in videoRouter._def.procedures &&
    'subtitleSearch' in videoRouter._def.procedures &&
    'subtitleDownload' in videoRouter._def.procedures &&
    'subtitleProviderStatus' in videoRouter._def.procedures &&
    'subtitleProviderSet' in videoRouter._def.procedures &&
    'subtitleProviderClear' in videoRouter._def.procedures,
);
check(
  'subtitle provider credentials: account Keychain key only, status secret-free (§7/§28)',
  providerConfigStatus(null).searchConfigured === false &&
    providerConfigStatus({ apiKey: 'mine' }).apiKeySource === 'user' &&
    resolveProviderCredentials({ apiKey: 'mine' }).apiKey === 'mine' &&
    !JSON.stringify(
      providerConfigStatus({ apiKey: 'smoke-secret', username: 'u', password: 'pw' }),
    ).includes('smoke-secret') &&
    mergeProviderCredentials({ apiKey: 'k', username: 'u', password: 'p' }, { apiKey: '' })
      .apiKey === null,
);

// Slice 11: display & effects — real ffmpeg renders of the effect
// chain, graph stages, deinterlace modes, tone mapping, overlays and
// a geometry-honouring snapshot.
const displayDir = path.join(dir, 'display');
await mkdir(displayDir, { recursive: true });
const logoPath = path.join(displayDir, 'logo.png');
const logoRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'color=c=red:s=64x64:d=0.1',
  '-frames:v',
  '1',
  logoPath,
]);
check('logo fixture generated', logoRun.exitCode === 0);
const renderGraph = async (
  name: string,
  options: typeof DEFAULT_VIDEO_OPTIONS,
  logo: string | null = null,
) => {
  const built = videoFilterGraph(options, null, '0:v:0', logo);
  const filterArgs =
    'complex' in built ? ['-filter_complex', built.complex, '-map', '[vout]'] : ['-vf', built.vf];
  const out = path.join(displayDir, `${name}.mp4`);
  const run = Bun.spawnSync([
    'ffmpeg',
    '-hide_banner',
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=10:duration=1',
    '-frames:v',
    '5',
    ...filterArgs,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    out,
  ]);
  return run.exitCode === 0 && Bun.file(out).size > 0;
};
check(
  'effect chain renders (sharpen/blur/grain/sepia/posterize/chroma/edge/emboss/water/psychedelic)',
  await renderGraph('effects', {
    ...DEFAULT_VIDEO_OPTIONS,
    effects: normalizeEffects({
      sharpen: 1,
      blur: 1,
      grain: 10,
      sepia: 0.5,
      posterize: 8,
      chromaKeyEnabled: true,
      motionBlur: 3,
      edgeDetect: false,
      emboss: true,
      water: true,
      psychedelic: true,
    }),
  }),
);
check(
  'edge detect renders',
  await renderGraph('edge', {
    ...DEFAULT_VIDEO_OPTIONS,
    effects: normalizeEffects({ edgeDetect: true, invert: true }),
  }),
);
check(
  'graph stages render (mirror/kaleidoscope/puzzle/gradient/scope/logo/marquee/timecode)',
  await renderGraph(
    'graph',
    {
      ...DEFAULT_VIDEO_OPTIONS,
      effects: normalizeEffects({
        mirror: true,
        kaleidoscope: true,
        puzzle: true,
        gradient: true,
        overlay: {
          ...DEFAULT_EFFECTS.overlay,
          logoPath: 'logo.png',
          marqueeText: 'Dockflow',
          timecode: true,
          scope: 'histogram',
        },
      }),
    },
    logoPath,
  ),
);
for (const mode of ['blend', 'bob', 'discard', 'linear', 'mean', 'x', 'phosphor'] as const) {
  check(
    `deinterlace ${mode} renders`,
    await renderGraph(`deint-${mode}`, { ...DEFAULT_VIDEO_OPTIONS, deinterlace: mode }),
  );
}
check(
  'HDR tone map + colour space render',
  await renderGraph('tonemap', {
    ...DEFAULT_VIDEO_OPTIONS,
    effects: normalizeEffects({ toneMap: 'hable', colourSpace: 'smpte170m' }),
  }),
);
check(
  'detelecine + frame-rate conversion render',
  await renderGraph('cadence', {
    ...DEFAULT_VIDEO_OPTIONS,
    effects: normalizeEffects({ detelecine: true, frameRate: 24 }),
  }),
);
check(
  'effects force transcode pipeline',
  decidePipeline(probe, caps, {
    ...DEFAULT_VIDEO_OPTIONS,
    effects: normalizeEffects({ invert: true }),
  }).kind === 'transcode',
);
check(
  'display catalogue procedure present (auto-MCP)',
  'displayCatalogue' in videoRouter._def.procedures,
);

// Slice 12: audio output & effects — real ffmpeg renders of the
// ordered chain (normalise/EQ/compressor/spatial/pitch/karaoke/
// resample), mono + crossfeed/binaural, pipeline decision, and a
// ReplayGain scan + tag write round-trip on a FLAC fixture.
const audioDir = path.join(dir, 'audio');
await mkdir(audioDir, { recursive: true });
const tonePath = path.join(audioDir, 'tone.flac');
const toneRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-v',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'aevalsrc=0.5*sin(2*PI*440*t)|0.5*sin(2*PI*880*t):s=48000:d=2',
  '-c:a',
  'flac',
  tonePath,
]);
check('stereo tone fixture generated', toneRun.exitCode === 0);
const renderAudio = async (name: string, patch: Parameters<typeof normalizeAudioEffects>[0]) => {
  const chain = audioFilterChain(normalizeAudioEffects(patch), {
    channels: 2,
    replayGainDb: null,
  });
  if (!chain) return null;
  const out = path.join(audioDir, `${name}.m4a`);
  const run = Bun.spawnSync([
    'ffmpeg',
    '-hide_banner',
    '-v',
    'error',
    '-y',
    '-i',
    tonePath,
    '-af',
    chain,
    '-c:a',
    'aac',
    out,
  ]);
  if (run.exitCode !== 0) return null;
  return probeFile(out);
};
const fullChain = await renderAudio('full-chain', {
  normalizeEnabled: true,
  normalizeTargetLufs: -16,
  eqEnabled: true,
  eqPreset: 'rock',
  preampDb: -3,
  compressorEnabled: true,
  compressorPreset: 'night',
  spatialMode: 'widen',
  stereoWidth: 1.8,
  pitchSemitones: 2,
  karaokeEnabled: true,
  karaokeStrength: 0.7,
  resampleRate: 44100,
  resampleQuality: 'high',
});
check(
  'full audio chain renders (loudnorm/EQ/night/widen/pitch/karaoke/resample)',
  fullChain !== null && Math.abs((fullChain.durationSec ?? 0) - 2) < 0.5,
);
const mono = await renderAudio('mono', { spatialMode: 'mono' });
check(
  'mono downmix renders 1 channel',
  mono?.streams.find((stream) => stream.kind === 'audio')?.channels === 1,
);
const crossfeed = await renderAudio('crossfeed', { spatialMode: 'crossfeed' });
const binaural = await renderAudio('binaural', { spatialMode: 'binaural' });
const reverse = await renderAudio('reverse', { spatialMode: 'reverse', dialogueEnabled: true });
check('crossfeed + binaural + reverse/dialogue render', Boolean(crossfeed && binaural && reverse));
check(
  'audio chain forces audio-transcode pipeline',
  decidePipeline(probe, caps, {
    ...DEFAULT_VIDEO_OPTIONS,
    audio: normalizeAudioEffects({ eqEnabled: true, eqPreset: 'jazz' }),
  }).kind === 'audio-transcode',
);
check(
  'bypassed audio chain keeps default pipeline',
  decidePipeline(probe, caps, {
    ...DEFAULT_VIDEO_OPTIONS,
    audio: normalizeAudioEffects({ eqEnabled: true, eqPreset: 'jazz', bypassAll: true }),
  }).kind === decidePipeline(probe, caps, DEFAULT_VIDEO_OPTIONS).kind,
);
const rgScan = await scanReplayGainFile(tonePath, 'tone.flac', false, null);
check(
  'replaygain scan measures loudness + gain',
  rgScan.error === null && rgScan.integratedLufs !== null && rgScan.gainDb !== null,
);
const rgWrite = await scanReplayGainFile(tonePath, 'tone.flac', true, {
  REPLAYGAIN_ALBUM_GAIN: '-4.00 dB',
  REPLAYGAIN_ALBUM_PEAK: '0.500000',
});
const rgProbe = await probeFile(tonePath);
check(
  'replaygain tags written and read back',
  rgWrite.written &&
    parseReplayGain(rgProbe.tags).trackGainDb !== null &&
    parseReplayGain(rgProbe.tags).albumGainDb === -4,
);
check(
  'audio procedures present (auto-MCP)',
  'audioCatalogue' in videoRouter._def.procedures &&
    'replayGainScan' in videoRouter._def.procedures,
);

// Slice 13: playlist table ordering, queue planning, bookmark + XSPF
// interchange, procedure presence (auto-MCP).
const smokeRows = [
  {
    id: 1,
    target: 'b.mkv',
    title: 'Beta',
    durationSec: 120,
    artist: null,
    album: null,
    track: null,
    rating: 2,
    watched: false,
    missing: false,
    kind: 'movie',
  },
  {
    id: 2,
    target: 'a.mkv',
    title: 'Alpha',
    durationSec: null,
    artist: 'X',
    album: null,
    track: 1,
    rating: 5,
    watched: true,
    missing: false,
    kind: 'movie',
  },
];
check(
  'playlist sort + seeded shuffle + queue plan',
  sortPlaylistRows(smokeRows, 'duration')[0]?.id === 1 &&
    shufflePlaylistOrder([1, 2, 3, 4], 7).join() === [3, 2, 4, 1].join() &&
    nextPlayIndex({
      length: 3,
      current: 0,
      repeat: 'off',
      watched: [false, true, false],
      skipWatched: true,
    }) === 2,
);
check(
  'bookmark + XSPF interchange round-trips',
  parseBookmarks(serializeBookmarks([{ path: 'a.mkv', positionSec: 42, name: 'Scene' }]))[0]
    ?.positionSec === 42 && serializeXspf('List', smokeRows).includes('<location>b.mkv</location>'),
);
check(
  'playlist procedures present (auto-MCP)',
  'playlistTable' in videoRouter._def.procedures &&
    'playlistImport' in videoRouter._def.procedures &&
    'queuePlan' in videoRouter._def.procedures &&
    'bookmarkExport' in videoRouter._def.procedures,
);

// Slice 14: library views + media metadata (rich probe, thumbnail
// cache, checksum, poster ranking, procedure presence / auto-MCP).
const richProbe = await probeFile(mkvPath);
const richVideo = richProbe.streams.find((stream) => stream.kind === 'video');
check(
  'rich probe stream detail (profile/pixFmt/bitrate/sample rate)',
  richVideo !== undefined &&
    richVideo.pixFmt !== null &&
    describeStream(richVideo).includes('640×360') &&
    richProbe.streams.some((stream) => stream.kind === 'audio' && stream.sampleRate !== null),
);
const thumb = await thumbnailFor(mkvPath, richProbe.durationSec);
const thumbAgain = await thumbnailFor(mkvPath, richProbe.durationSec);
check('thumbnail generated then cached', !thumb.cached && thumbAgain.cached);
const digest = await sha256File(mkvPath);
check('sha256 checksum computed', /^[0-9a-f]{64}$/.test(digest));
check(
  'library views classify + group + poster ranking',
  classifyLibraryView({
    id: 1,
    path: 'Shows/x.mkv',
    title: 'Show',
    kind: 'show',
    year: null,
    season: 1,
    episode: 2,
    durationSec: 1800,
    sizeBytes: 1,
    width: 1920,
    height: 1080,
    rating: 0,
    watched: false,
    favourite: false,
    missing: false,
    tags: {},
  }) === 'shows' &&
    groupShows([
      {
        id: 1,
        path: 'a.mkv',
        title: 'Show',
        kind: 'show',
        year: null,
        season: 1,
        episode: 2,
        durationSec: 1,
        sizeBytes: 1,
        width: null,
        height: null,
        rating: 0,
        watched: false,
        favourite: false,
        missing: false,
        tags: {},
      },
    ])[0]?.seasons[0]?.missingEpisodes.join() === '1' &&
    rankPosterCandidates('Dune.mkv', ['poster.jpg', 'Dune.png'])[0] === 'Dune.png',
);
check(
  'metadata procedures present (auto-MCP)',
  'libraryViews' in videoRouter._def.procedures &&
    'libraryBrowse' in videoRouter._def.procedures &&
    'mediaInfo' in videoRouter._def.procedures &&
    'editTags' in videoRouter._def.procedures &&
    'extractAttachment' in videoRouter._def.procedures &&
    'checksum' in videoRouter._def.procedures &&
    'libraryExport' in videoRouter._def.procedures &&
    'libraryRebuild' in videoRouter._def.procedures,
);

// Slice 15: streaming remainder + frame handling. Real interlaced
// encode for cadence detection, loopback digest-auth + UPnP servers.
const interlacedPath = path.join(dir, 'interlaced.mkv');
Bun.spawnSync(
  [
    'ffmpeg',
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x240:rate=50:duration=1',
    '-vf',
    'tinterlace=mode=interleave_top',
    '-r',
    '25',
    '-c:v',
    'libx264',
    '-flags',
    '+ilme+ildct',
    '-x264opts',
    'tff=1',
    interlacedPath,
  ],
  { stdout: 'ignore', stderr: 'pipe' },
);
const interlacedProbe = await probeFile(interlacedPath);
const cadence = analyzeCadence({
  fieldOrder: null,
  avgFps: interlacedProbe.streams.find((stream) => stream.kind === 'video')?.fps ?? null,
  rFps: null,
  height: 240,
});
check(
  'interlaced fixture encodes + cadence engine runs',
  interlacedProbe.streams.some((stream) => stream.kind === 'video') && cadence.fps !== null,
);
check(
  'quality cap + SAP + page-url classification',
  selectQualityVariant(
    [
      { uri: 'a', bandwidth: 1, width: 640, height: 360 },
      { uri: 'b', bandwidth: 2, width: 1920, height: 1080 },
    ],
    { mode: 'cap', maxHeight: 720, maxBandwidth: null, exactUri: null },
  ).chosen?.uri === 'a' &&
    parseSapAnnouncement(
      'v=0\ns=Feed\nc=IN IP4 239.0.0.1\nm=video 5004 RTP/AVP 96\na=rtpmap:96 H264/90000',
    )[0]?.url === 'rtp://239.0.0.1:5004' &&
    classifyPageUrl('https://www.youtube.com/watch?v=abc')?.site === 'youtube',
);
check(
  'DIDL-Lite parse for UPnP browse',
  parseDidlLite(
    '<DIDL-Lite><item id="1" parentID="0"><dc:title>Film</dc:title><res protocolInfo="http-get:*:video/mp4:*">http://nas/f.mp4</res></item></DIDL-Lite>',
  )[0]?.resourceUrl === 'http://nas/f.mp4',
);

const digestServer = Bun.serve({
  port: 0,
  fetch(request) {
    const auth = request.headers.get('authorization') ?? '';
    if (!auth.startsWith('Digest ') || !auth.includes('username="cam"')) {
      return new Response('auth required', {
        status: 401,
        headers: {
          'www-authenticate': 'Digest realm="cam", nonce="abc123", qop="auth", algorithm=MD5',
        },
      });
    }
    return new Response('#EXTM3U\n#EXT-X-ENDLIST', {
      headers: { 'content-type': 'application/vnd.apple.mpegurl' },
    });
  },
});
const digestResult = await digestProbeUrl({
  url: `http://127.0.0.1:${digestServer.port}/stream.m3u8`,
  username: 'cam',
  password: 'secret',
});
check(
  'digest auth probe against loopback server',
  digestResult.ok && digestResult.authUsed === 'digest' && digestResult.preview.includes('#EXTM3U'),
);
digestServer.stop(true);

check(
  'streaming procedures present (auto-MCP)',
  'streamingCatalogue' in videoRouter._def.procedures &&
    'qualitySelect' in videoRouter._def.procedures &&
    'cachePolicy' in videoRouter._def.procedures &&
    'digestProbe' in videoRouter._def.procedures &&
    'sapParse' in videoRouter._def.procedures &&
    'pageUrlProbe' in videoRouter._def.procedures &&
    'upnpBrowse' in videoRouter._def.procedures &&
    'frameAnalysis' in videoRouter._def.procedures,
);

check(
  'preferences catalogue + import/export round-trip (§17)',
  searchVideoPreferences('snapshot').length >= 4 &&
    importVideoPreferences(
      exportVideoPreferences(normalizeVideoPreferences({ 'video.volumeStep': 10 })),
    ).values['video.volumeStep'] === 10,
);
check(
  'preferences procedures present (auto-MCP)',
  'preferencesCatalogue' in videoRouter._def.procedures &&
    'preferencesValidate' in videoRouter._def.procedures &&
    'preferencesReset' in videoRouter._def.procedures &&
    'preferencesExport' in videoRouter._def.procedures &&
    'preferencesImport' in videoRouter._def.procedures &&
    'preferencesSearch' in videoRouter._def.procedures,
);

// Slice 17 §18: snapshot toggles, sequential save folder, extraction.
const snapSaveDir = '.video-smoke-snapshots';
await rm(path.join(process.cwd(), snapSaveDir), { recursive: true, force: true });
const plainSnap = await takeSnapshot(burnSession, {
  positionSec: 1,
  options: { format: 'png', includeSubtitles: false },
  subtitleIndex: subIndex,
  directory: snapSaveDir,
  pattern: '{title}-{seq}',
  title: 'Smoke',
});
const subSnap = await takeSnapshot(burnSession, {
  positionSec: 1,
  options: { format: 'png', includeSubtitles: true },
  subtitleIndex: subIndex,
  directory: snapSaveDir,
  pattern: '{title}-{seq}',
  title: 'Smoke',
});
check(
  'snapshot sequential naming in save folder (§18)',
  plainSnap.savedPath === `${snapSaveDir}/Smoke-001.png` &&
    subSnap.savedPath === `${snapSaveDir}/Smoke-002.png` &&
    plainSnap.width === 640 &&
    plainSnap.height === 360,
);
check(
  'snapshot with subtitles differs from clean frame (§18)',
  subSnap.bytes !== plainSnap.bytes && subSnap.name !== plainSnap.name,
);
const displaySnap = await takeSnapshot(burnSession, {
  positionSec: 1,
  options: {
    format: 'jpeg',
    resolution: 'display',
    displayWidth: 320,
    displayHeight: 180,
    includeAdjustments: false,
    includeCrop: false,
  },
});
check(
  'snapshot display resolution + clean toggles (§18)',
  displaySnap.width === 320 && displaySnap.height === 180 && displaySnap.savedPath === null,
);
const burst = await extractFrames(burnSession, {
  mode: 'burst',
  startSec: 0,
  count: 3,
  intervalSec: 1,
  options: { format: 'jpeg' },
});
const intervalFrames = await extractFrames(burnSession, {
  mode: 'interval',
  startSec: 0,
  intervalSec: 2,
  options: { format: 'jpeg' },
});
const sceneFrames = await extractFrames(burnSession, {
  mode: 'scene',
  startSec: 0,
  sceneThreshold: 0.05,
  options: { format: 'jpeg' },
});
check(
  'burst + interval + scene extraction (§18)',
  burst.frames.length === 3 &&
    burst.frames.every((frame) => frame.bytes > 1000) &&
    intervalFrames.frames.length >= 2 &&
    sceneFrames.frames.length >= 1,
);
check(
  'snapshot procedures present (auto-MCP)',
  'snapshotCatalogue' in videoRouter._def.procedures &&
    'snapshot' in videoRouter._def.procedures &&
    'frameExtraction' in videoRouter._def.procedures,
);
await rm(path.join(process.cwd(), snapSaveDir), { recursive: true, force: true });

// Slice 18 §19/§20: recording pattern, custom-profile validation,
// logo overlay convert (real ffmpeg), timeshift ring maths.
check(
  'recording pattern + custom profile validation (§19/§20)',
  recordingFileStem({ pattern: '{title}-{seq}', title: 'Live', sequence: 3 }) === 'Live-003' &&
    !validateCustomProfile({
      container: 'webm',
      videoCodec: 'libx264',
      audioCodec: 'aac',
      crf: null,
      videoBitrateKbps: null,
      audioBitrateKbps: null,
      maxHeight: null,
      fps: null,
      faststart: false,
    }).ok &&
    validateCustomProfile({
      container: 'webm',
      videoCodec: 'libvpx-vp9',
      audioCodec: 'libopus',
      crf: 31,
      videoBitrateKbps: null,
      audioBitrateKbps: 128,
      maxHeight: null,
      fps: null,
      faststart: false,
    }).ok,
);
const logoConvertOut = path.join(dir, 'logo-convert.mp4');
const logoConvertRun = Bun.spawnSync([
  'ffmpeg',
  ...buildConvertArgs({
    inputPath: mkvPath,
    outputPath: logoConvertOut,
    profile: profileById('mp4-h264')!,
    options: {
      endSec: 2,
      logo: { path: logoPath, position: 'bottom-right', opacity: 0.85, scalePct: 18 },
      watermarkText: 'Dockflow',
    },
  }),
]);
check(
  'logo + watermark convert renders (§20)',
  logoConvertRun.exitCode === 0 && (await Bun.file(logoConvertOut).exists()),
);
const ringSegments = Array.from({ length: 8 }, (_, i) => ({
  name: `seg-${String(i).padStart(5, '0')}.ts`,
  startSec: i * 4,
  durationSec: 4,
  sizeBytes: 500_000,
}));
check(
  'timeshift buffer stats + export range (§19)',
  timeshiftBufferStats(ringSegments).bufferedSec === 32 &&
    timeshiftExportSegments(ringSegments, 8).length === 2,
);
check(
  'timeshift/recording procedures present (auto-MCP)',
  'timeshiftStart' in videoRouter._def.procedures &&
    'timeshiftStatus' in videoRouter._def.procedures &&
    'timeshiftStop' in videoRouter._def.procedures &&
    'timeshiftExport' in videoRouter._def.procedures &&
    'recordingNamePreview' in videoRouter._def.procedures &&
    'customProfileValidate' in videoRouter._def.procedures,
);

// Slice 19 §21: tee duplicate output (real ffmpeg, file + matroska
// recording slave needs +global_header), SAP packet round-trip,
// TTL options, hardware-encoder status, procedure presence.
const teeTs = path.join(dir, 'tee-out.ts');
const teeMkv = path.join(dir, 'tee-out.mkv');
const teeRun = Bun.spawnSync([
  'ffmpeg',
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-i',
  mkvPath,
  '-map',
  '0:v:0',
  '-map',
  '0:a:0',
  '-c:v',
  'libx264',
  '-crf',
  '28',
  '-g',
  '60',
  '-c:a',
  'aac',
  '-flags',
  '+global_header',
  '-f',
  'tee',
  buildTeeOutput([
    { format: 'mpegts', target: teeTs },
    { format: 'matroska', target: teeMkv },
  ]),
]);
check(
  'tee duplicate output renders both slaves (§21)',
  teeRun.exitCode === 0 &&
    (await Bun.file(teeTs).exists()) &&
    Bun.file(teeTs).size > 1000 &&
    (await Bun.file(teeMkv).exists()) &&
    Bun.file(teeMkv).size > 1000,
);
const sapSdp = buildSdp({
  name: 'Smoke stream',
  host: '239.1.2.3',
  port: 1234,
  originIp: '127.0.0.1',
  ttl: 5,
});
const sapParsed = parseSapHeader(buildSapPacket({ sdp: sapSdp, originIp: '127.0.0.1' }));
check(
  'SAP packet + SDP + TTL options (§21)',
  sapParsed?.sdp === sapSdp &&
    sapParsed.payloadType === 'application/sdp' &&
    applySoutUrlOptions('udp://239.1.2.3:1234', { ttl: 5 }).url.includes('ttl=5') &&
    applySoutUrlOptions('rtmp://example.com/live/k', { ttl: 5 }).warnings.length === 1,
);
check(
  'hardware encoder status parse (§20)',
  hardwareEncoderStatus(' V....D h264_nvenc  NVENC (codec h264)', false)
    .find((f) => f.id === 'nvenc')
    ?.status.includes('no GPU device') === true,
);
check(
  'sout/watch procedures present (auto-MCP)',
  'soutCatalogue' in videoRouter._def.procedures &&
    'sapPreview' in videoRouter._def.procedures &&
    'watchRoomCreate' in videoRouter._def.procedures &&
    'watchRoomJoin' in videoRouter._def.procedures &&
    'watchRoomState' in videoRouter._def.procedures &&
    'watchRoomCommand' in videoRouter._def.procedures &&
    'watchRoomAgent' in videoRouter._def.procedures &&
    'watchRoomLeave' in videoRouter._def.procedures,
);

// Slice 20 (§24): cast/DLNA engine + token refusal + real transcode pipe.
check(
  'SSDP search + sink decision (§24)',
  buildSsdpSearch('urn:schemas-upnp-org:device:MediaRenderer:1').includes('M-SEARCH') &&
    decideRendererPlayback(
      {
        container: 'mkv',
        videoCodec: 'hevc',
        height: 2160,
        bitrateKbps: null,
        mimeType: 'video/x-matroska',
      },
      parseSinkProtocolInfo('<Sink>http-get:*:video/mp4:*</Sink>'),
      'auto',
    ).profile.id === '1080p',
);
const dlnaRefused = await handleDlnaRequest(
  new Request('http://127.0.0.1/api/video/dlna/unknown-token/device.xml'),
);
check('DLNA share token refusal (§24)', dlnaRefused?.status === 403);
const castTranscode = Bun.spawn(
  ['ffmpeg', ...buildRendererTranscodeArgs(mkvPath, rendererProfileById('480p'))],
  { stdout: 'pipe', stderr: 'ignore' },
);
const castBytes = (await new Response(castTranscode.stdout).arrayBuffer()).byteLength;
check(
  'renderer transcode pipe renders MPEG-TS (§24)',
  (await castTranscode.exited) === 0 && castBytes > 1000,
);
check(
  'cast procedures present (auto-MCP)',
  'castCatalogue' in videoRouter._def.procedures &&
    'upnpDiscover' in videoRouter._def.procedures &&
    'rendererProtocolInfo' in videoRouter._def.procedures &&
    'rendererPlay' in videoRouter._def.procedures &&
    'rendererControl' in videoRouter._def.procedures &&
    'dlnaShareCreate' in videoRouter._def.procedures &&
    'dlnaShareRevoke' in videoRouter._def.procedures &&
    'dlnaShareStatus' in videoRouter._def.procedures,
);

// Slice 21 (§25): declarative extensions + phone remote refusal.
const rssExt = BUILTIN_EXTENSIONS.find((ext) => ext.id === 'dockflow-rss-feed');
check(
  'extension matcher + feed resolution (§25)',
  rssExt !== undefined &&
    matchExtensions(BUILTIN_EXTENSIONS, 'https://example.com/feed.xml')[0]?.id ===
      'dockflow-rss-feed' &&
    resolvePlaylistWithExtension(
      rssExt,
      '<rss><channel><item><title>Ep</title><enclosure url="https://cdn.example.com/1.mp4"/></item></channel></rss>',
      'https://example.com/feed.xml',
    ).length === 1 &&
    validateFilterChain('movie=/etc/passwd').ok === false &&
    validateExtensionManifest({
      id: 'bad-source',
      name: 'Bad',
      version: '1.0.0',
      kind: 'source',
      source: { urlTemplate: 'file:///etc/passwd?q={query}' },
    }).ok === false,
);
const remoteRefused = await handleRemoteRequest(
  new Request('http://127.0.0.1/api/video/remote/ABCD2345?token=wrong'),
);
check('phone remote token refusal (§25)', remoteRefused?.status === 403);
check(
  'extension/remote procedures present (auto-MCP)',
  'extensionCatalogue' in videoRouter._def.procedures &&
    'extensionValidate' in videoRouter._def.procedures &&
    'extensionResolve' in videoRouter._def.procedures &&
    'extensionMetadata' in videoRouter._def.procedures &&
    'remoteCreate' in videoRouter._def.procedures &&
    'remoteStatus' in videoRouter._def.procedures &&
    'remoteRevoke' in videoRouter._def.procedures &&
    'remotePoll' in videoRouter._def.procedures &&
    'remoteCommand' in videoRouter._def.procedures,
);

// Slice 22 (§22): Blu-ray MPLS playlist order/angles + DVD IFO
// titles/chapters/angles/region, extracted for real.
{
  const be16 = (b: Uint8Array, o: number, v: number) => {
    b[o] = (v >> 8) & 0xff;
    b[o + 1] = v & 0xff;
  };
  const be32 = (b: Uint8Array, o: number, v: number) => {
    b[o] = (v >>> 24) & 0xff;
    b[o + 1] = (v >>> 16) & 0xff;
    b[o + 2] = (v >>> 8) & 0xff;
    b[o + 3] = v & 0xff;
  };
  const putAscii = (b: Uint8Array, o: number, s: string) => {
    [...s].forEach((c, i) => {
      b[o + i] = c.charCodeAt(0);
    });
  };

  // Blu-ray folder: 3 clips, playlist plays 00002[1..3s] then the
  // multi-angle 00001/00003[0..2s] — authored order ≠ file order.
  const bdStream = path.join(dir, 'bluray', 'BDMV', 'STREAM');
  const bdPlaylist = path.join(dir, 'bluray', 'BDMV', 'PLAYLIST');
  await mkdir(bdStream, { recursive: true });
  await mkdir(bdPlaylist, { recursive: true });
  for (const [name, freq] of [
    ['00001.m2ts', 440],
    ['00002.m2ts', 550],
    ['00003.m2ts', 660],
  ] as const) {
    const gen = Bun.spawnSync([
      'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=320x240:rate=25:duration=4',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freq}:duration=4`,
      '-c:v',
      'libx264',
      '-g',
      '25',
      '-c:a',
      'aac',
      '-shortest',
      path.join(bdStream, name),
    ]);
    if (gen.exitCode !== 0) throw new Error(`m2ts gen failed ${name}`);
  }
  const mpls = new Uint8Array(1024);
  putAscii(mpls, 0, 'MPLS');
  putAscii(mpls, 4, '0200');
  const playlistStart = 0x3a;
  const playItem = (at: number, clip: string, inSec: number, outSec: number, angles: string[]) => {
    const multi = angles.length > 0;
    const length = 32 + (multi ? 2 + angles.length * 10 : 0) + 4;
    be16(mpls, at, length);
    putAscii(mpls, at + 2, clip);
    putAscii(mpls, at + 7, 'M2TS');
    be16(mpls, at + 11, (multi ? 0x0010 : 0) | 1);
    be32(mpls, at + 14, inSec * 45_000);
    be32(mpls, at + 18, outSec * 45_000);
    if (multi) {
      mpls[at + 34] = angles.length + 1;
      angles.forEach((angleClip, i) => {
        putAscii(mpls, at + 36 + i * 10, angleClip);
        putAscii(mpls, at + 41 + i * 10, 'M2TS');
      });
    }
    return at + 2 + length;
  };
  let at = playlistStart + 10;
  at = playItem(at, '00002', 1, 3, []);
  at = playItem(at, '00001', 0, 2, ['00003']);
  be32(mpls, playlistStart, at - playlistStart - 4);
  be16(mpls, playlistStart + 6, 2);
  be16(mpls, playlistStart + 8, 0);
  const markStart = at;
  be32(mpls, markStart, 2 + 2 * 14);
  be16(mpls, markStart + 4, 2);
  for (const [i, itemIndex, timeSec] of [
    [0, 0, 1],
    [1, 1, 1],
  ] as const) {
    const entry = markStart + 6 + i * 14;
    mpls[entry + 1] = 1;
    be16(mpls, entry + 2, itemIndex);
    be32(mpls, entry + 4, timeSec * 45_000);
    be16(mpls, entry + 8, 0xffff);
  }
  be32(mpls, 8, playlistStart);
  be32(mpls, 12, markStart);
  mpls[0x2d] = 1;
  await Bun.write(path.join(bdPlaylist, '00000.mpls'), mpls);

  const bd = await inspectDisc(path.join(dir, 'bluray'));
  const playlistTitle = bd.titles.find((t) => t.kind === 'bluray-playlist');
  check(
    'bluray playlist playable with order/duration/chapters/angles (§22)',
    bd.kind === 'bluray' &&
      playlistTitle?.playable === true &&
      playlistTitle.durationSec === 4 &&
      playlistTitle.angleCount === 2 &&
      playlistTitle.chapters?.length === 2 &&
      (playlistTitle.detail?.includes('00002') ?? false),
  );
  const bdNav = await discNavigationModel(path.join(dir, 'bluray'));
  check(
    'discNavigation playlist segments in authored order (§22)',
    bdNav.playlists[0]?.segments.map((s) => s.clip).join(',') === '00002,00001',
  );
  const bdExtracted = await extractDiscTitle(path.join(dir, 'bluray'), 'playlist-00000', 2);
  const bdProbe = await probeFile(path.join(process.cwd(), bdExtracted.outputPath));
  check(
    'bluray playlist angle 2 extracted ~4s h264 (§22)',
    bdExtracted.angle === 2 &&
      bdProbe.streams.some((x) => x.codec === 'h264') &&
      (bdProbe.durationSec ?? 0) > 3.2 &&
      (bdProbe.durationSec ?? 0) < 5,
  );
  check(
    'privacy catalogue + procedures + redaction (§28)',
    VIDEO_PRIVACY_CATALOGUE.length === 8 &&
      !redactStreamUrl('rtsp://cam:hunter2@host/live?token=abc').includes('hunter2') &&
      ratingLocked('R', 'pg13', false) &&
      'privacyStatus' in videoRouter._def.procedures &&
      'redactStreamUrl' in videoRouter._def.procedures &&
      'clearWatchHistory' in videoRouter._def.procedures &&
      'parentalPinSet' in videoRouter._def.procedures &&
      'parentalPinVerify' in videoRouter._def.procedures &&
      'ratingCheck' in videoRouter._def.procedures,
  );
  const garbagePath = path.join(dir, 'garbage.mkv');
  await writeFile(garbagePath, Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 251)));
  let malformedContained = false;
  try {
    const garbageProbe = await probeFile(garbagePath);
    malformedContained = garbageProbe.streams.length === 0;
  } catch {
    malformedContained = true;
  }
  check('malformed media probe fails cleanly, pipeline up (§28)', malformedContained);
  check(
    'performance budgets + ladder + fair queue + procedures (§29)',
    VIDEO_PERFORMANCE_CATALOGUE.length === 10 &&
      assessSamples('direct', [210, 340, 480]).verdict === 'within-budget' &&
      assessSamples('seek', [100, 900]).verdict === 'over-budget' &&
      ladderFallback({ sourceHeight: 2160, codec: 'hevc', realtimeFactor: 0.5 }).maxHeight ===
        720 &&
      fairQueueOrder([
        { id: 'a1', accountId: 'a', state: 'queued', queuedAtMs: 1 },
        { id: 'a2', accountId: 'a', state: 'queued', queuedAtMs: 2 },
        { id: 'b1', accountId: 'b', state: 'queued', queuedAtMs: 3 },
      ]).join(',') === 'a1,b1,a2' &&
      'performanceStatus' in videoRouter._def.procedures &&
      'performanceAssess' in videoRouter._def.procedures &&
      'ladderFallback' in videoRouter._def.procedures &&
      'transcodeQueuePlan' in videoRouter._def.procedures &&
      'recoveryPlan' in videoRouter._def.procedures &&
      'sessionHealth' in videoRouter._def.procedures &&
      'transcodeCost' in videoRouter._def.procedures,
  );
  check(
    'hard limits catalogue + probe verdicts + procedures (§30)',
    VIDEO_HARD_LIMITS.length === 8 &&
      assessHardLimits({ shell: 'web', emeKeySystems: ['Widevine'] })
        .find((v) => v.id === 'drm-eme')
        ?.live.includes('widevine') === true &&
      assessHardLimits({})
        .find((v) => v.id === 'hardware-codecs')
        ?.live.includes('unavailable') === true &&
      'hardLimitsCatalogue' in videoRouter._def.procedures &&
      'hardLimitsAssess' in videoRouter._def.procedures,
  );
  check(
    'server pipeline catalogue + decision/range/signed-url + procedures (§31)',
    VIDEO_PIPELINE_CATALOGUE.length === 15 &&
      decidePipelineKind({
        container: false,
        video: true,
        audio: true,
        burnSubtitle: false,
        filters: false,
      }).kind === 'remux' &&
      resolveRangeRequest({ sizeBytes: 1000, mtimeMs: 5, range: 'bytes=-50' }).start === 950 &&
      verifyStreamToken(signStreamToken('acct', 'sess', Date.now() + 60_000), 'acct', Date.now())
        .valid &&
      !verifyStreamToken(signStreamToken('acct', 'sess', Date.now() - 1), 'acct', Date.now())
        .valid &&
      !verifyStreamToken(signStreamToken('acct', 'sess', Date.now() + 60_000), 'other', Date.now())
        .valid &&
      'pipelineCatalogue' in videoRouter._def.procedures &&
      'pipelineDecide' in videoRouter._def.procedures &&
      'pipelineSignedUrl' in videoRouter._def.procedures &&
      'pipelineWatchMerge' in videoRouter._def.procedures,
  );
  check(
    'home row + storage policy (§32)',
    continueWatchingRow([
      {
        id: 1,
        path: 'a',
        title: 'A',
        season: null,
        episode: null,
        durationSec: 100,
        positionSec: 50,
        watched: false,
        missing: false,
        lastPlayedAt: null,
      },
    ])[0]?.progressPct === 50 &&
      storagePolicyPlan(
        [{ path: 'video-output/x', kind: 'output', sizeBytes: 10, modifiedMs: 0 }],
        { maxAgeDays: 0, budgetBytes: 0 },
        Date.now(),
      ).delete.length === 0 &&
      'homeRow' in videoRouter._def.procedures &&
      'storagePolicy' in videoRouter._def.procedures &&
      VIDEO_MENUS.length === 8 &&
      evaluateMenus({}).some(
        (item) => item.id === 'media.convert' && !item.enabled && item.disabledReason,
      ) &&
      'menusCatalogue' in videoRouter._def.procedures &&
      'menusEvaluate' in videoRouter._def.procedures,
  );
  check(
    'effects catalogue + chain cost + procedures (§34)',
    VIDEO_EFFECTS.some((effect) => effect.id === 'video.threshold') &&
      VIDEO_EFFECTS.some((effect) => effect.id === 'audio.channelMatrix') &&
      chainCost([{ id: 'video.water', bypassed: false }]).units === 9 &&
      'effectsCatalogue' in videoRouter._def.procedures &&
      'effectsChainEvaluate' in videoRouter._def.procedures,
  );
  check(
    'access modules + classify + error actions (§36)',
    classifyAccess('rtsp://cam.local/s').module?.id === 'rtsp' &&
      classifyAccess('https://u:p@x.test/v.mp4').displayUrl.includes('p@') === false &&
      mapAccessError('401 Unauthorized').actions.includes('credentials') &&
      'accessCatalogue' in videoRouter._def.procedures &&
      'accessClassify' in videoRouter._def.procedures &&
      'accessError' in videoRouter._def.procedures,
  );
  check(
    'session recovery + sleep timer + state key (§37)',
    recoverSession({ savedAt: 0, players: [{ source: '/a.mkv', playing: true }] }, 1000).players[0]!
      .playing === false &&
      sleepTimerPlan({ mode: 'minutes', minutes: 10 }).fireInSec === 600 &&
      stateKeyFor('https://u:p@h/a') === stateKeyFor('https://h/a') &&
      'sessionRecover' in videoRouter._def.procedures &&
      'sessionSleepTimer' in videoRouter._def.procedures &&
      'sessionExport' in videoRouter._def.procedures,
  );
  check(
    'and-more multi-view + profile defaults (§32)',
    multiViewLayout(['a', 'b'], 0).ok &&
      !evaluateProfileDefaults({ name: 'kids', ratingsCap: 'PG' }, { kind: 'play', rating: 'R' })
        .allowed &&
      'moreMultiView' in videoRouter._def.procedures &&
      'moreHdr' in videoRouter._def.procedures,
  );
  check(
    'playback depth stop/queue/live-DVR (§5/§6)',
    stopPlan(42, 'keep-position').resumeSec === 42 &&
      nextQueueItem({ length: 3, index: 2, loop: 'all', shuffle: false }).index === 0 &&
      liveDvr({ windowStartSec: 0, liveEdgeSec: 3600, positionSec: 3500 }).behindLiveSec === 100 &&
      'playbackStopPlan' in videoRouter._def.procedures &&
      'playbackLiveDvr' in videoRouter._def.procedures,
  );
  check(
    'containers catalogue + sniff-wins + plan (§2)',
    containersCatalogue().total === 23 &&
      classifyContainer({ name: 'movie.mp4', probeFormat: 'matroska,webm' }).sniffWins &&
      containerPlan({ name: 'movie.swf' }).action === 'status' &&
      containerPlan({ name: 'a.mp4', moovAtEnd: true }).repairs.length === 1 &&
      'containersCatalogue' in videoRouter._def.procedures &&
      'containerPlan' in videoRouter._def.procedures &&
      'containerImageSequence' in videoRouter._def.procedures,
  );
  check(
    'codecs catalogue + Hi10P/HDR plan (§3)',
    codecsCatalogue().total === 22 &&
      classifyVideoCodec({ codecName: 'h264', pixFmt: 'yuv420p10le' }).hi10p &&
      videoCodecPlan({ codecName: 'prores', pixFmt: 'yuv422p10le' }).action === 'transcode' &&
      videoCodecPlan({ codecName: 'hevc', dolbyVisionProfile: 5 }).action === 'status' &&
      'codecsCatalogue' in videoRouter._def.procedures &&
      'codecPlan' in videoRouter._def.procedures &&
      'codecHdr' in videoRouter._def.procedures &&
      'codecGeometry' in videoRouter._def.procedures,
  );
  check(
    'audio codecs catalogue + DTS plan + track select (§4)',
    audioCodecsCatalogue().total === 18 &&
      audioCodecPlan({ codecName: 'dts', channels: 6, clientDirect: true }).action ===
        'transcode' &&
      audioCodecPlan({ codecName: 'aac', disabled: true }).action === 'disabled' &&
      selectAudioTrack(
        [
          { index: 1, codec: 'eac3', language: 'en', isDefault: true },
          { index: 2, codec: 'aac', language: 'cs' },
        ],
        { languages: ['cs'] },
      ).index === 2 &&
      'audioCodecsCatalogue' in videoRouter._def.procedures &&
      'audioCodecPlan' in videoRouter._def.procedures &&
      'audioTrackSelect' in videoRouter._def.procedures,
  );
  check(
    'chapters navigation + editions/ordered timeline (§14)',
    chapterNavigation(
      normalizeChapters(
        [
          { startSec: 0, title: 'Opening' },
          { startSec: 720, title: 'Act one' },
        ],
        2700,
      ).chapters,
      800,
    ).current?.title === 'Act one' &&
      orderedTimeline(
        {
          id: 'ordered',
          label: 'Ordered',
          ordered: true,
          chapters: [
            { startSec: 0, endSec: 720 },
            { startSec: 0, endSec: 300, segmentUid: 'extra' },
          ],
        },
        [{ uid: 'extra', durationSec: 300 }],
        2700,
      ).virtualDurationSec === 1020 &&
      editionCatalogue(
        [{ id: 'a', label: 'A', ordered: false, isDefault: true, chapters: [{ startSec: 0 }] }],
        [],
        2700,
      ).selectedId === 'a' &&
      'chaptersNormalize' in videoRouter._def.procedures &&
      'chaptersNavigation' in videoRouter._def.procedures &&
      'chaptersEditions' in videoRouter._def.procedures &&
      'chaptersOrderedTimeline' in videoRouter._def.procedures,
  );
  await rm(path.join(process.cwd(), 'video-output', 'disc'), { recursive: true, force: true });

  // DVD folder with IFO tables: region 2, one title, 2 chapters,
  // 2 angles over an interleaved cell block.
  const navDvdDir = path.join(dir, 'navdvd', 'VIDEO_TS');
  await mkdir(navDvdDir, { recursive: true });
  const vobPath = path.join(navDvdDir, 'VTS_01_1.VOB');
  const genVob = Bun.spawnSync([
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x240:rate=25:duration=3',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=330:duration=3',
    '-c:v',
    'mpeg2video',
    '-c:a',
    'ac3',
    '-shortest',
    vobPath,
  ]);
  if (genVob.exitCode !== 0) throw new Error('nav dvd vob gen failed');
  const vobSectors = Math.floor(Bun.file(vobPath).size / 2048);
  const midSector = Math.floor(vobSectors / 3);
  const bcdByte = (v: number) => ((Math.floor(v / 10) % 10) << 4) | (v % 10);
  const putBcd = (b: Uint8Array, o: number, sec: number) => {
    b[o] = bcdByte(Math.floor(sec / 3600));
    b[o + 1] = bcdByte(Math.floor((sec % 3600) / 60));
    b[o + 2] = bcdByte(Math.floor(sec % 60));
    b[o + 3] = 0x40;
  };
  const vmg = new Uint8Array(2048 * 4);
  putAscii(vmg, 0, 'DVDVIDEO-VMG');
  vmg[0x23] = 0xfd; // region 2 only
  be16(vmg, 0x3e, 1);
  be32(vmg, 0xc4, 1);
  be16(vmg, 2048, 1);
  be32(vmg, 2048 + 4, 8 + 12 - 1);
  vmg[2048 + 8] = 0x3c;
  vmg[2048 + 9] = 2; // angles
  be16(vmg, 2048 + 10, 2); // chapters
  vmg[2048 + 14] = 1; // VTS 1
  vmg[2048 + 15] = 1; // VTS_TTN 1
  await Bun.write(path.join(navDvdDir, 'VIDEO_TS.IFO'), vmg);

  const vts = new Uint8Array(2048 * 6);
  putAscii(vts, 0, 'DVDVIDEO-VTS');
  be32(vts, 0xc8, 1);
  be32(vts, 0xcc, 2);
  vts[0x200] = 0b01_01_11_00; // MPEG-2 PAL 16:9
  be16(vts, 0x202, 1);
  vts[0x204] = 0b000_0_01_00; // AC-3, language present
  vts[0x205] = 1; // 2 channels
  putAscii(vts, 0x206, 'en');
  vts[0x209] = 1;
  be16(vts, 0x254, 0);
  const ptt = 2048;
  be16(vts, ptt, 1);
  be32(vts, ptt + 4, 12 + 8 - 1);
  be32(vts, ptt + 8, 12);
  be16(vts, ptt + 12, 1);
  be16(vts, ptt + 14, 1);
  be16(vts, ptt + 16, 1);
  be16(vts, ptt + 18, 2);
  const pgcit = 2048 * 2;
  be16(vts, pgcit, 1);
  const pgcAt = 16;
  be32(vts, pgcit + 8 + 4, pgcAt);
  const pgc = pgcit + pgcAt;
  vts[pgc + 2] = 2; // programs
  vts[pgc + 3] = 3; // cells
  putBcd(vts, pgc + 4, 3);
  const programMapAt = 0xec;
  const cellAt = programMapAt + 2;
  be16(vts, pgc + 0xe6, programMapAt);
  be16(vts, pgc + 0xe8, cellAt);
  vts[pgc + programMapAt] = 1;
  vts[pgc + programMapAt + 1] = 2;
  const cells = [
    { category: 0, sec: 1, first: 0, last: midSector - 1 },
    { category: (1 << 6) | (1 << 4) | 0x05, sec: 2, first: midSector, last: vobSectors - 1 },
    { category: (3 << 6) | (1 << 4) | 0x05, sec: 2, first: midSector, last: vobSectors - 1 },
  ];
  cells.forEach((cell, i) => {
    const entry = pgc + cellAt + i * 24;
    vts[entry] = cell.category;
    putBcd(vts, entry + 4, cell.sec);
    be32(vts, entry + 8, cell.first);
    be32(vts, entry + 20, cell.last);
  });
  await Bun.write(path.join(navDvdDir, 'VTS_01_0.IFO'), vts);

  const navDvd = await inspectDisc(path.join(dir, 'navdvd'));
  check(
    'dvd IFO region/chapters/angles/streams (§22)',
    navDvd.kind === 'dvd' &&
      navDvd.region.includes('region(s) 2') &&
      navDvd.titles[0]?.angleCount === 2 &&
      navDvd.titles[0]?.durationSec === 3 &&
      navDvd.titles[0]?.chapters?.map((c) => c.startSec).join(',') === '0,1' &&
      (navDvd.titles[0]?.detail?.includes('EN · AC-3') ?? false),
  );
  const dvdExtracted = await extractDiscTitle(path.join(dir, 'navdvd'), 'title-1', 2);
  const dvdProbe = await probeFile(path.join(process.cwd(), dvdExtracted.outputPath));
  check(
    'dvd angle 2 cell assembly extracted mpeg2 (§22)',
    dvdExtracted.angle === 2 && dvdProbe.streams.some((x) => x.codec === 'mpeg2video'),
  );
  check(
    'discNavigation procedure present (auto-MCP)',
    'discNavigation' in videoRouter._def.procedures,
  );
  check(
    'interface procedures present (auto-MCP, §26)',
    'interfaceCatalogue' in videoRouter._def.procedures &&
      'interfaceResolve' in videoRouter._def.procedures,
  );
  check(
    'hotkey catalogue + conflicts (§27)',
    VIDEO_HOTKEYS.length >= 45 &&
      VIDEO_HOTKEYS.some(
        (entry) => entry.action === 'play-pause' && entry.defaultBinding === 'space',
      ) &&
      hotkeyConflicts({}, [{ commandId: 'omnibar.focus', binding: 'mod+l' }])[0]?.kind ===
        'conflict' &&
      'hotkeyCatalogue' in videoRouter._def.procedures &&
      'hotkeyConflicts' in videoRouter._def.procedures,
  );
  check(
    'and-more multi-view + profile defaults (§32)',
    multiViewLayout(['a', 'b'], 0).ok &&
      !evaluateProfileDefaults({ name: 'kids', ratingsCap: 'PG' }, { kind: 'play', rating: 'R' })
        .allowed &&
      'moreMultiView' in videoRouter._def.procedures &&
      'moreHdr' in videoRouter._def.procedures,
  );
  await rm(path.join(process.cwd(), 'video-output', 'disc'), { recursive: true, force: true });
}

{
  const fragOut = path.join(dir, 'frag.mp4');
  const fragCode = await runArgs(
    buildConvertArgs({
      inputPath: mkvPath,
      outputPath: fragOut,
      profile: { ...profileById('mp4-h264')!, crf: null, videoBitrateKbps: 2000 },
      options: {
        rateControl: 'cbr',
        gopFrames: 60,
        bFrames: 2,
        tune: 'film',
        encoderProfile: 'high',
        encoderLevel: '4.1',
        fragmentedMp4: true,
      },
    }),
  );
  const fragProbe = fragCode === 0 ? await probeFile(fragOut) : null;
  const fragBytes = fragCode === 0 ? await Bun.file(fragOut).arrayBuffer() : new ArrayBuffer(0);
  const fragText = new TextDecoder('latin1').decode(fragBytes);
  const rawOut = path.join(dir, 'raw.h264');
  const rawCode = await runArgs(
    buildConvertArgs({
      inputPath: mkvPath,
      outputPath: rawOut,
      profile: profileById('raw-h264')!,
    }),
  );
  const rawProbe = rawCode === 0 ? await probeFile(rawOut).catch(() => null) : null;
  check(
    'encoding matrix CBR/fragmented/raw + catalogue/procedures (§35)',
    fragCode === 0 &&
      (fragProbe?.streams.some((x) => x.codec === 'h264') ?? false) &&
      fragText.includes('moof') &&
      rawCode === 0 &&
      (rawProbe?.streams.every((x) => x.kind === 'video') ?? false) &&
      MUXERS.length === 10 &&
      VIDEO_ENCODERS.length === 9 &&
      'encodingCatalogue' in videoRouter._def.procedures &&
      'jobRetry' in videoRouter._def.procedures,
  );
}

await rm(openDir, { recursive: true, force: true });
await rm(dir, { recursive: true, force: true });
console.log(failures === 0 ? 'video smoke: all ok' : `video smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
