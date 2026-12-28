import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  AUDIO_STAGES,
  type AudioEffectsState,
  audioFilterChain,
  audioOutputChannels,
  COMPRESSOR_PRESET_NAMES,
  CROSSFEED_PROFILES,
  DEFAULT_AUDIO_EFFECTS,
  EQ_PRESET_NAMES,
  normalizeAudioEffects,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  replayGainDbFor,
  SPATIAL_MODES,
} from '../lib/video-audio';
import {
  COLOUR_SPACES,
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayState,
  deinterlaceFilter,
  displayGraphStages,
  type EffectsState,
  effectFilters,
  geometryFilters,
  isDefaultEffects,
  normalizeDisplay,
  normalizeEffects,
  SCOPE_OVERLAYS,
  TONE_MAP_CURVES,
} from '../lib/video-display';
import type { MediaStreamDetail } from '../lib/video-metadata';
import {
  type ProbeCacheStamp,
  probeCacheFresh,
  probeCacheKey,
  resolveRangeRequest,
} from '../lib/video-pipeline';
import {
  FRAME_EXTRACTION_MODES,
  normalizeSnapshotOptions,
  planFrameExtraction,
  SNAPSHOT_FORMATS,
  SNAPSHOT_RESOLUTIONS,
  type SnapshotOptions,
  sequentialSnapshotName,
  snapshotDimensions,
  snapshotExtension,
} from '../lib/video-snapshot';
import { getAuth } from './auth';
import { hasHostAccess } from './host-access';
import { effectiveHost } from './hosts/effective-host';
import { fetchRemoteToCache } from './hosts/remote-source';
import { hostProcedure, protectedProcedure, t } from './procedure';
import { videoAccessProcedures } from './video-access';
import { videoAndMoreProcedures } from './video-and-more';
import { videoAudioProcedures } from './video-audio';
import { videoAudioCodecProcedures } from './video-audio-codecs';
import { handleDlnaRequest, videoCastProcedures } from './video-cast';
import { videoChapterProcedures } from './video-chapters';
import { videoCodecProcedures } from './video-codecs';
import { videoContainerProcedures } from './video-containers';
import { handleSoutRequest, videoConvertProcedures } from './video-convert';
import { handleCaptureRequest, videoDiscProcedures } from './video-disc';
import { videoEffectProcedures } from './video-effects';
import { handleRemoteRequest, videoExtensionProcedures } from './video-extensions';
import { videoHardLimitsProcedures } from './video-hard-limits';
import { videoHomeProcedures } from './video-home';
import { videoHotkeyProcedures } from './video-hotkeys';
import { videoInterfaceProcedures } from './video-interface';
import { videoLibraryProcedures } from './video-library';
import { videoMenuProcedures } from './video-menus';
import { videoMetadataProcedures } from './video-metadata';
import { videoMoreProcedures } from './video-more';
import { handleNetworkRequest, videoNetworkProcedures } from './video-network';
import { videoOpenProcedures } from './video-open';
import { videoPerformanceProcedures } from './video-performance';
import { videoPipelineProcedures } from './video-pipeline';
import { videoPlaybackDepthProcedures } from './video-playback-depth';
import { videoPlaylistProcedures } from './video-playlist';
import { videoPreferenceProcedures } from './video-preferences';
import { videoPrivacyProcedures } from './video-privacy';
import { videoRecordingProcedures } from './video-recording';
import { videoSessionProcedures } from './video-session';
import { videoSoutProcedures } from './video-sout';
import { videoStreamingProcedures } from './video-streaming';
import { videoSubtitleProcedures } from './video-subtitles';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Video slice 1 (docs/plans/video-player.md): server probes with ffprobe,
 * decides direct / remux / audio-transcode / transcode from the client's
 * decode capabilities, and prepares every byte the client decodes —
 * Range-served file for direct play, ffmpeg HLS (fMP4) segment cache for
 * remux/transcode, WebVTT conversion + original ASS extraction for
 * subtitles (JASSUB renders ASS client-side). Every procedure is
 * auto-projected as an MCP tool (ADR-0028); file sources are host-gated.
 *
 * Engine choice (researched, Patrik approved 2026-12-27): Shaka Player
 * over hls.js — one engine for HLS + DASH + multi-DRM + offline, where
 * hls.js is HLS-only and would force a second engine later; JASSUB
 * (libass WASM, the mpv renderer) over ass.js — main-thread ass.js
 * collapses on heavy ASS typesetting. System ffmpeg now, binary path
 * env-configurable so jellyfin-ffmpeg drops in when a GPU host exists.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
const CACHE_DIR = path.join(process.cwd(), 'data', 'video-cache');
const MAX_SESSIONS_PER_USER = 16;

/** Rich stream detail (slice 14 §13): profile/level, pixel format,
 * bit depth, colour/HDR, channel layout, sample rate, per-stream
 * bitrate, attachment filename/mimetype. */
export type VideoStreamInfo = MediaStreamDetail;

export interface VideoProbe {
  container: string;
  extension: string;
  durationSec: number | null;
  bitrate: number | null;
  streams: VideoStreamInfo[];
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  tags: Record<string, string>;
}

export type PipelineKind = 'direct' | 'remux' | 'audio-transcode' | 'transcode' | 'burn-in';

export interface VideoAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  gamma: number;
  hue: number;
}
export interface VideoOptions {
  audioStream: number | null;
  burnSubtitle: number | null;
  deinterlace: DeinterlaceMode;
  adjustments: VideoAdjustments;
  /** Slice 11 §8 server effect filters + overlays. */
  effects: EffectsState;
  /** Slice 11 §8 geometry; client-live, snapshot honours it. */
  display: DisplayState;
  maxHeight: number | null;
  /** A/V sync: positive delays audio, negative advances it (slice 9). */
  audioDelayMs: number;
  /** Slice 12 §10 ordered audio effects chain. */
  audio: AudioEffectsState;
}
export const DEFAULT_VIDEO_OPTIONS: VideoOptions = {
  audioStream: null,
  burnSubtitle: null,
  deinterlace: 'off',
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  effects: DEFAULT_EFFECTS,
  display: DEFAULT_DISPLAY,
  maxHeight: null,
  audioDelayMs: 0,
  audio: DEFAULT_AUDIO_EFFECTS,
};
export interface Rendition {
  id: string;
  width: number;
  height: number;
  videoBitrate: number;
  audioBitrate: number;
}
const LADDER: Array<{ height: number; videoBitrate: number; audioBitrate: number }> = [
  { height: 1080, videoBitrate: 8_000_000, audioBitrate: 192_000 },
  { height: 720, videoBitrate: 4_000_000, audioBitrate: 160_000 },
  { height: 480, videoBitrate: 1_500_000, audioBitrate: 128_000 },
  { height: 360, videoBitrate: 800_000, audioBitrate: 96_000 },
  { height: 240, videoBitrate: 400_000, audioBitrate: 64_000 },
];
/** ABR ladder capped by source (and maxHeight), pure for smoke. */
export function ladderFor(probe: VideoProbe, maxHeight: number | null): Rendition[] {
  const v = probe.streams.find((x) => x.kind === 'video');
  const srcH = v?.height ?? 720;
  const srcW = v?.width ?? 1280;
  const cap = Math.min(srcH, maxHeight ?? srcH);
  const rungs = LADDER.filter((r) => r.height <= cap);
  const list = rungs.length
    ? rungs
    : [{ height: cap, videoBitrate: 800_000, audioBitrate: 96_000 }];
  // Always include source height as top rung when below 1080 and not a rung.
  if (cap < 1080 && !list.some((r) => r.height === cap))
    list.unshift({ height: cap, videoBitrate: 4_000_000, audioBitrate: 160_000 });
  return list.map((r, i) => ({
    id: `v${i}`,
    height: r.height,
    width: Math.max(2, Math.round((srcW * r.height) / srcH / 2) * 2),
    videoBitrate: r.videoBitrate,
    audioBitrate: r.audioBitrate,
  }));
}
export function filterChain(
  options: VideoOptions,
  rendition: Rendition | null,
  extraBefore: string[] = [],
): string {
  const f: string[] = [];
  const deinterlace = deinterlaceFilter(options.deinterlace ?? 'off');
  if (deinterlace) f.push(deinterlace);
  f.push(...extraBefore);
  const a = options.adjustments;
  if (a.brightness !== 0 || a.contrast !== 1 || a.saturation !== 1 || a.gamma !== 1)
    f.push(
      `eq=brightness=${a.brightness}:contrast=${a.contrast}:saturation=${a.saturation}:gamma=${a.gamma}`,
    );
  if (a.hue !== 0) f.push(`hue=h=${a.hue}`);
  f.push(...effectFilters(normalizeEffects(options.effects)));
  if (rendition) f.push(`scale=${rendition.width}:${rendition.height}:flags=lanczos`);
  f.push('format=yuv420p');
  return f.join(',');
}

/**
 * Full video filter graph (slice 11): single-chain effects stay a
 * plain -vf; graph effects (mirror/kaleidoscope/puzzle/gradient/
 * scopes/logo overlay) become a -filter_complex with [vout] output.
 * Exported for smoke.
 */
export function videoFilterGraph(
  options: VideoOptions,
  rendition: Rendition | null,
  inputLabel: string,
  logoAbsPath: string | null,
  extraBefore: string[] = [],
  finalLabel = 'vout',
): { vf: string } | { complex: string; out: string } {
  const base = filterChain(options, rendition, extraBefore);
  const stages = displayGraphStages(normalizeEffects(options.effects), logoAbsPath);
  if (stages.length === 0) return { vf: base };
  let graph = `[${inputLabel}]${base}[stage0]`;
  stages.forEach((stage, index) => {
    const last = index === stages.length - 1;
    graph += `;${stage.graph
      .replace('[in]', `[stage${index}]`)
      .replace('[out]', last ? `[${finalLabel}]` : `[stage${index + 1}]`)}`;
  });
  return { complex: graph, out: finalLabel };
}
/**
 * Audio-delay filter (slice 9 synchronisation): adelay pads silence,
 * atrim+asetpts advances. Exported for smoke.
 */
export function audioDelayFilter(audioDelayMs: number): string | null {
  const ms = Math.min(60_000, Math.max(-60_000, Math.round(audioDelayMs)));
  if (ms === 0) return null;
  if (ms > 0) return `adelay=${ms}:all=1`;
  return `atrim=start=${(-ms / 1000).toFixed(3)},asetpts=PTS-STARTPTS`;
}
const BITMAP_SUBS = new Set(['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle', 'xsub']);
export const isBitmapSubtitle = (codec: string) => BITMAP_SUBS.has(codec);

interface VideoSession {
  id: string;
  userId: string;
  absPath: string;
  relPath: string;
  probe: VideoProbe;
  pipeline: PipelineKind;
  reason: string;
  cacheKey: string;
  positionSec: number;
  createdAt: number;
  options: VideoOptions;
  logoAbsPath: string | null;
  renditions: Rendition[];
}

const sessions = new Map<string, VideoSession>();
const segmentJobs = new Map<string, Promise<void>>();

async function run(
  command: string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, stdout, stderr };
}

interface RawStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  profile?: string;
  level?: number;
  width?: number | undefined;
  height?: number | undefined;
  pix_fmt?: string;
  bits_per_raw_sample?: string;
  color_space?: string;
  color_transfer?: string;
  color_primaries?: string;
  channels?: number | undefined;
  channel_layout?: string;
  sample_rate?: string;
  bit_rate?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  disposition?: { default?: number; forced?: number; attached_pic?: number };
  tags?: Record<string, string>;
}

function parseFrameRate(value: string | undefined): number | null {
  if (!value) return null;
  const [num, den] = value.split('/').map(Number);
  if (!num || !Number.isFinite(num)) return null;
  const fps = den && Number.isFinite(den) && den !== 0 ? num / den : num;
  return fps > 0 && fps <= 240 ? Math.round(fps * 1000) / 1000 : null;
}

const probeCache = new Map<string, { stamp: ProbeCacheStamp; probe: VideoProbe }>();
const PROBE_CACHE_MAX = 256;

/** Slice 28 §31: ffprobe cached per file, hash+size+mtime invalidation. */
export async function probeFile(absPath: string): Promise<VideoProbe> {
  let stamp: ProbeCacheStamp | null = null;
  try {
    const info = await stat(absPath);
    stamp = { path: absPath, sizeBytes: info.size, mtimeMs: info.mtimeMs };
    const cached = probeCache.get(probeCacheKey(stamp));
    if (cached && probeCacheFresh(cached.stamp, stamp)) return cached.probe;
  } catch {
    stamp = null;
  }
  const probe = await probeFileUncached(absPath);
  if (stamp) {
    if (probeCache.size >= PROBE_CACHE_MAX) {
      const oldest = probeCache.keys().next().value;
      if (oldest) probeCache.delete(oldest);
    }
    probeCache.set(probeCacheKey(stamp), { stamp, probe });
  }
  return probe;
}

async function probeFileUncached(absPath: string): Promise<VideoProbe> {
  const result = await run(
    [
      FFPROBE,
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      absPath,
    ],
    30_000,
  );
  if (result.code !== 0) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `ffprobe failed: ${result.stderr.slice(0, 300)}`,
    });
  }
  const parsed = JSON.parse(result.stdout) as {
    format?: {
      format_name?: string;
      duration?: string;
      bit_rate?: string;
      tags?: Record<string, string>;
    };
    streams?: RawStream[];
    chapters?: Array<{ start_time?: string; end_time?: string; tags?: { title?: string } }>;
  };
  const kindOf = (stream: RawStream): VideoStreamInfo['kind'] =>
    stream.codec_type === 'video' && stream.disposition?.attached_pic
      ? 'attachment'
      : stream.codec_type === 'video' ||
          stream.codec_type === 'audio' ||
          stream.codec_type === 'subtitle'
        ? stream.codec_type
        : stream.codec_type === 'attachment'
          ? 'attachment'
          : 'data';
  return {
    container: parsed.format?.format_name ?? 'unknown',
    extension: path.extname(absPath).toLowerCase(),
    durationSec: parsed.format?.duration ? Number(parsed.format.duration) : null,
    bitrate: parsed.format?.bit_rate ? Number(parsed.format.bit_rate) : null,
    streams: (parsed.streams ?? []).map((stream) => ({
      index: stream.index,
      kind: kindOf(stream),
      codec: stream.codec_name ?? 'unknown',
      profile: stream.profile ?? null,
      level: stream.level && stream.level > 0 ? stream.level : null,
      width: stream.width ?? null,
      height: stream.height ?? null,
      fps: parseFrameRate(stream.avg_frame_rate) ?? parseFrameRate(stream.r_frame_rate),
      pixFmt: stream.pix_fmt ?? null,
      bitDepth: stream.bits_per_raw_sample ? Number(stream.bits_per_raw_sample) || null : null,
      colorSpace: stream.color_space ?? null,
      colorTransfer: stream.color_transfer ?? null,
      colorPrimaries: stream.color_primaries ?? null,
      channels: stream.channels ?? null,
      channelLayout: stream.channel_layout ?? null,
      sampleRate: stream.sample_rate ? Number(stream.sample_rate) || null : null,
      bitrate: stream.bit_rate ? Number(stream.bit_rate) || null : null,
      language: stream.tags?.language ?? null,
      title: stream.tags?.title ?? null,
      isDefault: stream.disposition?.default === 1,
      isForced: stream.disposition?.forced === 1,
      attachedPic: stream.disposition?.attached_pic === 1,
      filename: stream.tags?.filename ?? null,
      mimetype: stream.tags?.mimetype ?? null,
    })),
    chapters: (parsed.chapters ?? []).map((chapter) => ({
      startSec: Number(chapter.start_time ?? 0),
      endSec: Number(chapter.end_time ?? 0),
      title: chapter.tags?.title ?? null,
    })),
    tags: parsed.format?.tags ?? {},
  };
}

const capabilitiesInput = z
  .object({
    h264: z.boolean().default(true),
    hevc: z.boolean().default(false),
    vp9: z.boolean().default(true),
    av1: z.boolean().default(false),
    aac: z.boolean().default(true),
    opus: z.boolean().default(true),
    mp3: z.boolean().default(true),
    flac: z.boolean().default(false),
    mp4Container: z.boolean().default(true),
    webmContainer: z.boolean().default(true),
  })
  .prefault({});

type Capabilities = z.infer<typeof capabilitiesInput>;

const VIDEO_CODEC_CAP: Record<string, keyof Capabilities> = {
  h264: 'h264',
  hevc: 'hevc',
  vp9: 'vp9',
  av1: 'av1',
};
const AUDIO_CODEC_CAP: Record<string, keyof Capabilities> = {
  aac: 'aac',
  opus: 'opus',
  mp3: 'mp3',
  flac: 'flac',
};

/** The §5.1 decision matrix, pure for the smoke script. */
export function decidePipeline(
  probe: VideoProbe,
  caps: Capabilities,
  options: VideoOptions = DEFAULT_VIDEO_OPTIONS,
): { kind: PipelineKind; reason: string } {
  if (options.burnSubtitle !== null) {
    const sub = probe.streams.find((s) => s.index === options.burnSubtitle);
    return {
      kind: 'burn-in',
      reason: `Subtitle stream ${options.burnSubtitle} (${sub?.codec ?? 'unknown'}) burned in server-side; ABR ladder applies.`,
    };
  }
  const a = options.adjustments;
  if (
    options.deinterlace !== 'off' ||
    a.brightness !== 0 ||
    a.contrast !== 1 ||
    a.saturation !== 1 ||
    a.gamma !== 1 ||
    a.hue !== 0 ||
    !isDefaultEffects(normalizeEffects(options.effects))
  ) {
    return {
      kind: 'transcode',
      reason: 'Deinterlace/adjustments/effects requested; server filter chain + ABR ladder.',
    };
  }
  const audioEffects = normalizeAudioEffects(options.audio);
  const replayGainDb = replayGainDbFor(
    probe.tags,
    audioEffects.replayGainMode,
    audioEffects.replayGainPreventClipping,
  );
  const audioChain = audioFilterChain(audioEffects, {
    channels: probe.streams.find((s) => s.kind === 'audio')?.channels ?? null,
    replayGainDb,
  });
  if (options.audioDelayMs !== 0 || audioChain !== null) {
    const videoStream = probe.streams.find((s) => s.kind === 'video');
    const videoCap = videoStream ? VIDEO_CODEC_CAP[videoStream.codec] : undefined;
    const videoOk = !videoStream || (videoCap !== undefined && caps[videoCap]);
    const what =
      audioChain !== null && options.audioDelayMs !== 0
        ? `Audio effects chain + ${options.audioDelayMs} ms delay`
        : audioChain !== null
          ? 'Audio effects chain'
          : `Audio delay ${options.audioDelayMs} ms`;
    return videoOk
      ? {
          kind: 'audio-transcode',
          reason: `${what} applied server-side; copy video, encode AAC.`,
        }
      : {
          kind: 'transcode',
          reason: `${what} + undecodable video; encode H.264/AAC ladder.`,
        };
  }
  const video = probe.streams.find((s) => s.kind === 'video');
  if (options.audioStream === -1) {
    const videoCapDisabled = video ? VIDEO_CODEC_CAP[video.codec] : undefined;
    const videoOkDisabled = !video || (videoCapDisabled !== undefined && caps[videoCapDisabled]);
    return videoOkDisabled
      ? { kind: 'remux', reason: 'Audio disabled; copy video, map no audio stream.' }
      : {
          kind: 'transcode',
          reason: 'Audio disabled + undecodable video; encode H.264 ladder, no audio.',
        };
  }
  const audio =
    probe.streams.find((s) => s.kind === 'audio' && s.isDefault) ??
    probe.streams.find((s) => s.kind === 'audio');
  const videoCap = video ? VIDEO_CODEC_CAP[video.codec] : undefined;
  const videoOk = !video || (videoCap !== undefined && caps[videoCap]);
  const audioCap = audio ? AUDIO_CODEC_CAP[audio.codec] : undefined;
  const audioOk = !audio || (audioCap !== undefined && caps[audioCap]);
  // ffprobe reports both MKV and WebM as "matroska,webm"; the file
  // extension disambiguates which container the client would receive.
  const containerOk =
    (['.mp4', '.m4v', '.mov'].includes(probe.extension) && caps.mp4Container) ||
    (probe.extension === '.webm' && caps.webmContainer);
  if (videoOk && audioOk && containerOk) {
    return {
      kind: 'direct',
      reason: 'Container and codecs are client-decodable; Range-served as-is.',
    };
  }
  if (videoOk && audioOk) {
    return {
      kind: 'remux',
      reason: `Codecs decodable, container (${probe.container}) is not; stream-copy to HLS fMP4.`,
    };
  }
  if (videoOk) {
    return {
      kind: 'audio-transcode',
      reason: `Audio codec ${audio?.codec} is not client-decodable; copy video, encode AAC.`,
    };
  }
  return {
    kind: 'transcode',
    reason: `Video codec ${video?.codec} is not client-decodable; encode H.264/AAC HLS ladder rung.`,
  };
}

function selectedAudio(session: VideoSession) {
  if (session.options.audioStream === -1) return undefined;
  const audios = session.probe.streams.filter((s) => s.kind === 'audio');
  return (
    audios.find((s) => s.index === session.options.audioStream) ??
    audios.find((s) => s.isDefault) ??
    audios[0]
  );
}
function ffmpegArgs(
  session: VideoSession,
  outDir: string,
  rendition: Rendition | null = null,
): string[] {
  const probe = session.probe;
  const video = probe.streams.find((s) => s.kind === 'video');
  const audio = selectedAudio(session);
  const args = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-i', session.absPath];
  const burn = session.options.burnSubtitle;
  const burnStream = burn !== null ? probe.streams.find((s) => s.index === burn) : undefined;
  const reencode = session.pipeline === 'transcode' || session.pipeline === 'burn-in';
  if (reencode && video) {
    const extra: string[] = [];
    if (burnStream && !isBitmapSubtitle(burnStream.codec)) {
      const esc = session.absPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
      extra.push(
        `subtitles='${esc}':si=${probe.streams.filter((s) => s.kind === 'subtitle').findIndex((s) => s.index === burn)}`,
      );
    }
    const bitmapBurn = burnStream && isBitmapSubtitle(burnStream.codec);
    const built = videoFilterGraph(
      session.options,
      rendition,
      `0:${video.index}`,
      session.logoAbsPath ?? null,
      extra,
      bitmapBurn ? 'preburn' : 'vout',
    );
    if (bitmapBurn) {
      const graph =
        'vf' in built
          ? `[0:${video.index}]${built.vf}[preburn];[preburn][0:${burn}]overlay[vout]`
          : `${built.complex};[preburn][0:${burn}]overlay[vout]`;
      args.push('-filter_complex', graph, '-map', '[vout]');
    } else if ('complex' in built) {
      args.push('-filter_complex', built.complex, '-map', '[vout]');
    } else {
      args.push('-vf', built.vf, '-map', `0:${video.index}`);
    }
  } else if (video) args.push('-map', `0:${video.index}`);
  if (audio) args.push('-map', `0:${audio.index}`);
  if (reencode) {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20');
    if (rendition)
      args.push(
        '-maxrate',
        String(rendition.videoBitrate),
        '-bufsize',
        String(rendition.videoBitrate * 2),
      );
    args.push('-g', '120', '-keyint_min', '120', '-sc_threshold', '0');
  } else {
    args.push('-c:v', 'copy');
  }
  if (audio) {
    const audioEffects = normalizeAudioEffects(session.options.audio);
    const chain = audioFilterChain(audioEffects, {
      channels: audio.channels,
      replayGainDb: replayGainDbFor(
        probe.tags,
        audioEffects.replayGainMode,
        audioEffects.replayGainPreventClipping,
      ),
    });
    const delayFilter = audioDelayFilter(session.options.audioDelayMs ?? 0);
    const combined = [chain, delayFilter].filter(Boolean).join(',');
    if (combined) args.push('-af', combined);
    if (
      !combined &&
      session.pipeline === 'remux' &&
      (audio.codec === 'aac' || audio.codec === 'mp3')
    ) {
      args.push('-c:a', 'copy');
    } else {
      args.push(
        '-c:a',
        'aac',
        '-b:a',
        String(rendition?.audioBitrate ?? 192_000),
        '-ac',
        String(audioOutputChannels(audioEffects)),
      );
      if (audioEffects.resampleRate > 0 && !audioEffects.bypassAll)
        args.push('-ar', String(audioEffects.resampleRate));
    }
  }
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '6',
    '-hls_segment_type',
    'fmp4',
    '-hls_flags',
    'independent_segments',
    '-hls_segment_filename',
    path.join(outDir, 'seg%05d.m4s'),
    '-hls_fmp4_init_filename',
    'init.mp4',
    path.join(outDir, 'index.m3u8'),
  );
  return args;
}

/** Start (or join) segment jobs; resolves when playable. Transcode/burn-in
 * produce an ABR ladder + master playlist; remux/audio single variant. */
export async function ensureSegments(session: VideoSession): Promise<string> {
  const outDir = path.join(CACHE_DIR, session.cacheKey);
  await mkdir(outDir, { recursive: true });
  session.renditions ??= [];
  session.options ??= DEFAULT_VIDEO_OPTIONS;
  const multi = session.renditions.length > 1;
  const firstDir = multi ? path.join(outDir, session.renditions[0]!.id) : outDir;
  if (await Bun.file(path.join(outDir, '.complete')).exists()) return outDir;
  let job = segmentJobs.get(session.cacheKey);
  if (!job) {
    job = (async () => {
      const variants = multi ? session.renditions : [null];
      // Two encoder slots: renditions run in pairs, not all at once.
      for (let i = 0; i < variants.length; i += 2) {
        await Promise.all(
          variants.slice(i, i + 2).map(async (rendition) => {
            const dir = rendition && multi ? path.join(outDir, rendition.id) : outDir;
            await mkdir(dir, { recursive: true });
            const result = await run(ffmpegArgs(session, dir, rendition), 6 * 60 * 60 * 1000);
            if (result.code !== 0)
              throw new Error(`ffmpeg segmenting failed: ${result.stderr.slice(0, 500)}`);
          }),
        );
      }
      if (multi) {
        const master = [
          '#EXTM3U',
          '#EXT-X-VERSION:7',
          ...session.renditions.flatMap((r) => [
            `#EXT-X-STREAM-INF:BANDWIDTH=${r.videoBitrate + r.audioBitrate},RESOLUTION=${r.width}x${r.height},CODECS="avc1.640028,mp4a.40.2"`,
            `${r.id}/index.m3u8`,
          ]),
        ].join('\n');
        await Bun.write(path.join(outDir, 'master.m3u8'), master + '\n');
      }
      await Bun.write(path.join(outDir, '.complete'), new Date().toISOString());
    })();
    segmentJobs.set(session.cacheKey, job);
    job.catch(() => segmentJobs.delete(session.cacheKey));
  }
  for (let attempt = 0; attempt < 900; attempt++) {
    if (
      (await Bun.file(path.join(firstDir, 'index.m3u8')).exists()) &&
      (await Bun.file(path.join(firstDir, 'seg00000.m4s')).exists()) &&
      (!multi || (await Bun.file(path.join(outDir, 'master.m3u8')).exists()) || attempt > 50)
    ) {
      if (multi && !(await Bun.file(path.join(outDir, 'master.m3u8')).exists())) {
        const master = [
          '#EXTM3U',
          '#EXT-X-VERSION:7',
          ...session.renditions.flatMap((r) => [
            `#EXT-X-STREAM-INF:BANDWIDTH=${r.videoBitrate + r.audioBitrate},RESOLUTION=${r.width}x${r.height},CODECS="avc1.640028,mp4a.40.2"`,
            `${r.id}/index.m3u8`,
          ]),
        ].join('\n');
        await Bun.write(path.join(outDir, 'master.m3u8'), master + '\n');
      }
      return outDir;
    }
    await Bun.sleep(200);
  }
  throw new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Segmenting did not produce a playable playlist',
  });
}

export interface SnapshotRequest {
  options?: Partial<SnapshotOptions>;
  /** Active subtitle stream index to burn when includeSubtitles. */
  subtitleIndex?: number | null;
}

export interface SnapshotResult {
  name: string;
  fileName: string;
  positionSec: number;
  format: SnapshotOptions['format'];
  width: number | null;
  height: number | null;
  bytes: number;
  savedPath: string | null;
}

function subtitleBurnFilter(session: VideoSession, subtitleIndex: number | null): string | null {
  if (subtitleIndex === null) return null;
  const stream = session.probe.streams.find((s) => s.index === subtitleIndex);
  if (!stream || stream.kind !== 'subtitle' || isBitmapSubtitle(stream.codec)) return null;
  const esc = session.absPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const si = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .findIndex((s) => s.index === subtitleIndex);
  return `subtitles='${esc}':si=${si}`;
}

/** Filter args for one snapshot frame honouring the §18 toggles. */
function snapshotFilterArgs(
  session: VideoSession,
  display: DisplayState,
  options: SnapshotOptions,
  subtitleIndex: number | null,
): string[] {
  const video = session.probe.streams.find((s) => s.kind === 'video');
  const videoIndex = video?.index ?? 0;
  const effectiveOptions: VideoOptions = options.includeAdjustments
    ? session.options
    : {
        ...session.options,
        adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
        effects: DEFAULT_EFFECTS,
        deinterlace: 'off',
      };
  const extra: string[] = [];
  if (options.includeCrop) extra.push(...geometryFilters(display));
  const burn = options.includeSubtitles ? subtitleBurnFilter(session, subtitleIndex) : null;
  if (burn) extra.push(burn);
  const dims = snapshotDimensions(video?.width ?? 1280, video?.height ?? 720, options);
  if (dims.scaleFilter) extra.push(dims.scaleFilter);
  const bitmapBurn =
    options.includeSubtitles &&
    subtitleIndex !== null &&
    isBitmapSubtitle(session.probe.streams.find((s) => s.index === subtitleIndex)?.codec ?? '');
  const built = videoFilterGraph(
    effectiveOptions,
    null,
    `0:${videoIndex}`,
    options.includeAdjustments ? (session.logoAbsPath ?? null) : null,
    extra,
    bitmapBurn ? 'preburn' : 'vout',
  );
  // JPEG needs full-range YUV; limited-range yuv420p trips mjpeg
  // strict compliance on some frames (burst at t=0).
  const finalFormat = options.format === 'jpeg' ? 'format=yuvj420p' : 'format=rgb24';
  if (bitmapBurn) {
    const graph =
      'vf' in built
        ? `[0:${videoIndex}]${built.vf}[preburn];[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`
        : `${built.complex};[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`;
    return ['-filter_complex', graph, '-map', '[vout]'];
  }
  return 'complex' in built
    ? ['-filter_complex', `${built.complex};[vout]${finalFormat}[snapout]`, '-map', '[snapout]']
    : ['-vf', `${built.vf},${finalFormat}`, '-map', `0:${videoIndex}`];
}

async function imageDimensions(
  file: string,
): Promise<{ width: number | null; height: number | null; bytes: number }> {
  const [info, probe] = await Promise.all([
    stat(file),
    run(
      [
        FFPROBE,
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_streams',
        '-select_streams',
        'v:0',
        file,
      ],
      15_000,
    ),
  ]);
  let width: number | null = null;
  let height: number | null = null;
  try {
    const parsed = JSON.parse(probe.stdout) as {
      streams?: Array<{ width?: number; height?: number }>;
    };
    width = parsed.streams?.[0]?.width ?? null;
    height = parsed.streams?.[0]?.height ?? null;
  } catch {
    // Dimensions are a readout; bytes still report.
  }
  return { width, height, bytes: info.size };
}

export async function snapshotFrame(
  session: VideoSession,
  positionSec: number,
  displayOverride?: DisplayState,
  format: 'jpeg' | 'png' = 'jpeg',
  request: SnapshotRequest = {},
): Promise<string> {
  const options = normalizeSnapshotOptions({ ...request.options, format });
  const dir = path.join(CACHE_DIR, session.cacheKey, 'snapshots');
  await mkdir(dir, { recursive: true });
  const display = normalizeDisplay(displayOverride ?? session.options.display);
  const stateHash = createHash('sha256')
    .update(
      JSON.stringify({
        display: options.includeCrop ? display : null,
        effects: options.includeAdjustments ? session.options.effects : null,
        adjustments: options.includeAdjustments ? session.options.adjustments : null,
        options,
        subtitleIndex: options.includeSubtitles ? (request.subtitleIndex ?? null) : null,
      }),
    )
    .digest('hex')
    .slice(0, 8);
  const name = `snap-${Math.round(positionSec * 1000)}-${stateHash}.${snapshotExtension(options.format)}`;
  const file = path.join(dir, name);
  if (!(await Bun.file(file).exists())) {
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        // copyts keeps source timestamps so a burned subtitle cue
        // matches the frame at the seek position.
        ...(options.includeSubtitles ? ['-copyts'] : []),
        '-ss',
        String(positionSec),
        '-i',
        session.absPath,
        '-frames:v',
        '1',
        ...snapshotFilterArgs(session, display, options, request.subtitleIndex ?? null),
        ...(options.format === 'png' ? [] : ['-q:v', '2']),
        file,
      ],
      60_000,
    );
    if (result.code !== 0 || !(await Bun.file(file).exists()))
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `snapshot failed: ${result.stderr.slice(0, 300) || 'no frame at that position'}`,
      });
  }
  return name;
}

/**
 * Save a rendered snapshot into a workspace folder with sequential
 * naming (never overwrites). Directory is workspace-relative and
 * goes through the shared path guard; empty directory = no save.
 */
export async function saveSnapshotToFolder(
  session: VideoSession,
  cacheName: string,
  input: {
    directory: string;
    pattern: string;
    title: string;
    positionSec: number;
    format: 'jpeg' | 'png';
  },
): Promise<{ savedPath: string; fileName: string } | null> {
  const directory = input.directory.trim();
  if (!directory) return null;
  const resolved = resolveWorkspacePath(directory);
  await assertWorkspacePathAllowed(resolved.abs);
  await mkdir(resolved.abs, { recursive: true });
  await assertWorkspacePathAllowed(resolved.abs);
  const existing = await readdir(resolved.abs).catch(() => [] as string[]);
  const fileName = sequentialSnapshotName(
    input.pattern || '{title}-{time}s',
    { title: input.title, positionSec: input.positionSec },
    input.format,
    existing,
  );
  const target = path.join(resolved.abs, fileName);
  await assertWorkspacePathAllowed(target);
  await copyFile(path.join(CACHE_DIR, session.cacheKey, 'snapshots', cacheName), target);
  return { savedPath: `${resolved.rel}/${fileName}`, fileName };
}

export async function takeSnapshot(
  session: VideoSession,
  input: {
    positionSec: number;
    display?: DisplayState | undefined;
    options?: Partial<SnapshotOptions> | undefined;
    subtitleIndex?: number | null | undefined;
    directory?: string | undefined;
    pattern?: string | undefined;
    title?: string | undefined;
  },
): Promise<SnapshotResult> {
  const options = normalizeSnapshotOptions(input.options);
  const name = await snapshotFrame(session, input.positionSec, input.display, options.format, {
    options,
    subtitleIndex: input.subtitleIndex ?? null,
  });
  const file = path.join(CACHE_DIR, session.cacheKey, 'snapshots', name);
  const dims = await imageDimensions(file);
  const saved = await saveSnapshotToFolder(session, name, {
    directory: input.directory ?? '',
    pattern: input.pattern ?? '{title}-{time}s',
    title: input.title ?? path.basename(session.relPath),
    positionSec: input.positionSec,
    format: options.format,
  });
  return {
    name,
    fileName: saved?.fileName ?? name,
    positionSec: input.positionSec,
    format: options.format,
    width: dims.width,
    height: dims.height,
    bytes: dims.bytes,
    savedPath: saved?.savedPath ?? null,
  };
}

/**
 * Burst / every-N-seconds / scene-change frame extraction (§18).
 * Burst and interval render planned timestamps through the same
 * snapshot path; scene mode runs one ffmpeg scene-detection pass.
 */
export async function extractFrames(
  session: VideoSession,
  input: {
    mode: 'burst' | 'interval' | 'scene';
    startSec?: number | undefined;
    endSec?: number | null | undefined;
    count?: number | undefined;
    intervalSec?: number | undefined;
    sceneThreshold?: number | undefined;
    display?: DisplayState | undefined;
    options?: Partial<SnapshotOptions> | undefined;
    subtitleIndex?: number | null | undefined;
    directory?: string | undefined;
    pattern?: string | undefined;
    title?: string | undefined;
  },
): Promise<{ mode: string; frames: SnapshotResult[] }> {
  const options = normalizeSnapshotOptions(input.options);
  const plan = planFrameExtraction({
    mode: input.mode,
    startSec: input.startSec,
    endSec: input.endSec,
    durationSec: session.probe.durationSec,
    count: input.count,
    intervalSec: input.intervalSec,
    sceneThreshold: input.sceneThreshold,
  });
  if (plan.mode !== 'scene') {
    const frames: SnapshotResult[] = [];
    for (const positionSec of plan.positionsSec) {
      frames.push(await takeSnapshot(session, { ...input, positionSec, options }));
    }
    return { mode: plan.mode, frames };
  }
  const dir = path.join(CACHE_DIR, session.cacheKey, 'snapshots');
  await mkdir(dir, { recursive: true });
  const display = normalizeDisplay(input.display ?? session.options.display);
  const start = Math.max(0, input.startSec ?? 0);
  const end = input.endSec ?? session.probe.durationSec ?? start + 60;
  const hash = createHash('sha256')
    .update(JSON.stringify({ start, end, plan, options }))
    .digest('hex')
    .slice(0, 8);
  const prefix = `scene-${hash}-`;
  const existing = (await readdir(dir).catch(() => [] as string[]))
    .filter((name) => name.startsWith(prefix))
    .sort();
  let positions: Array<number | null> = existing.map(() => null);
  if (existing.length === 0) {
    const filterArgs = snapshotFilterArgs(session, display, options, input.subtitleIndex ?? null);
    // Append scene selection + showinfo to whichever graph form came back.
    const scene = `select='eq(n,0)+gt(scene,${plan.sceneThreshold})',showinfo`;
    const args =
      filterArgs[0] === '-filter_complex'
        ? [
            '-filter_complex',
            `${filterArgs[1]};${filterArgs[3] ?? '[vout]'}${scene}[sceneout]`,
            '-map',
            '[sceneout]',
          ]
        : ['-vf', `${scene},${filterArgs[1]}`, '-map', filterArgs[3] ?? '0:v:0'];
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'info',
        '-y',
        '-ss',
        String(start),
        '-i',
        session.absPath,
        '-t',
        String(Math.max(0.1, end - start)),
        ...args,
        '-fps_mode',
        'vfr',
        '-frames:v',
        String(plan.maxFrames),
        ...(options.format === 'png' ? [] : ['-q:v', '2']),
        path.join(dir, `${prefix}%03d.${snapshotExtension(options.format)}`),
      ],
      300_000,
    );
    if (result.code !== 0)
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `scene extraction failed: ${result.stderr.slice(-300)}`,
      });
    positions = [...result.stderr.matchAll(/pts_time:([0-9.]+)/g)].map(
      (match) => start + Number(match[1]),
    );
  }
  const names = (await readdir(dir).catch(() => [] as string[]))
    .filter((name) => name.startsWith(prefix))
    .sort()
    .slice(0, plan.maxFrames);
  const frames: SnapshotResult[] = [];
  for (const [index, name] of names.entries()) {
    const dims = await imageDimensions(path.join(dir, name));
    const positionSec = positions[index] ?? start;
    const saved = await saveSnapshotToFolder(session, name, {
      directory: input.directory ?? '',
      pattern: input.pattern ?? '{title}-{time}s',
      title: input.title ?? path.basename(session.relPath),
      positionSec,
      format: options.format,
    });
    frames.push({
      name,
      fileName: saved?.fileName ?? name,
      positionSec,
      format: options.format,
      width: dims.width,
      height: dims.height,
      bytes: dims.bytes,
      savedPath: saved?.savedPath ?? null,
    });
  }
  return { mode: plan.mode, frames };
}

export async function storyboard(
  session: VideoSession,
): Promise<{ intervalSec: number; count: number }> {
  const duration = session.probe.durationSec ?? 0;
  const intervalSec = Math.max(5, Math.ceil(duration / 60 / 5) * 5 || 5);
  const count = Math.max(1, Math.min(60, Math.ceil(duration / intervalSec)));
  const dir = path.join(CACHE_DIR, session.cacheKey, 'storyboard');
  await mkdir(dir, { recursive: true });
  if (!(await Bun.file(path.join(dir, '.complete')).exists())) {
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        session.absPath,
        '-vf',
        `fps=1/${intervalSec},scale=160:-2`,
        '-frames:v',
        String(count),
        path.join(dir, 'sb%03d.jpg'),
      ],
      300_000,
    );
    if (result.code !== 0)
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `storyboard failed: ${result.stderr.slice(0, 300)}`,
      });
    await Bun.write(path.join(dir, '.complete'), 'ok');
  }
  return { intervalSec, count };
}

function publicSession(session: VideoSession) {
  const subtitles = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .map((s) => ({
      index: s.index,
      codec: s.codec,
      language: s.language,
      title: s.title,
      isDefault: s.isDefault,
      isForced: s.isForced,
      ass: s.codec === 'ass' || s.codec === 'ssa',
      bitmap: isBitmapSubtitle(s.codec),
      vttUrl: `/api/video/sub/${session.id}/${s.index}.vtt`,
      assUrl:
        s.codec === 'ass' || s.codec === 'ssa'
          ? `/api/video/sub/${session.id}/${s.index}.ass`
          : null,
    }));
  return {
    id: session.id,
    path: session.relPath,
    title: session.probe.tags.title ?? path.basename(session.relPath),
    probe: session.probe,
    pipeline: session.pipeline,
    reason: session.reason,
    manifestUrl:
      session.pipeline === 'direct'
        ? null
        : `/api/video/hls/${session.id}/${session.renditions.length > 1 ? 'master.m3u8' : 'index.m3u8'}`,
    renditions: session.renditions,
    options: session.options,
    audioTracks: session.probe.streams
      .filter((s) => s.kind === 'audio')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        language: s.language,
        title: s.title,
        channels: s.channels,
        isDefault: s.isDefault,
      })),
    chapters: session.probe.chapters,
    streamUrl: session.pipeline === 'direct' ? `/api/video/stream/${session.id}` : null,
    subtitles,
    subtitleFonts: session.probe.streams
      .filter((s) => s.kind === 'attachment')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        title: s.title,
        url: `/api/video/font/${session.id}/${s.index}`,
      })),
    positionSec: session.positionSec,
  };
}

const MAX_REMOTE_VIDEO_BYTES = 16 * 1024 * 1024 * 1024;

/**
 * SSH slice 4: a video path on a selected SSH host is materialised
 * once into the local cache (keyed by size+mtime) so ffprobe/ffmpeg
 * and Range serving keep seekable files; Local paths resolve in the
 * workspace as before.
 */
async function resolveVideoSource(
  userId: string,
  relPath: string,
): Promise<{ abs: string; rel: string; mtimeMs: number; size: number }> {
  const host = await effectiveHost(userId);
  if (host.kind === 'ssh') {
    const fetched = await fetchRemoteToCache(host, relPath, {
      cacheDir: path.join(CACHE_DIR, 'remote'),
      maxBytes: MAX_REMOTE_VIDEO_BYTES,
    });
    return { abs: fetched.abs, rel: fetched.rel, mtimeMs: fetched.mtimeMs, size: fetched.size };
  }
  const { abs, rel } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return { abs, rel, mtimeMs: info.mtimeMs, size: info.size };
}

async function openSession(
  userId: string,
  relPath: string,
  caps: Capabilities,
  options: VideoOptions = DEFAULT_VIDEO_OPTIONS,
): Promise<VideoSession> {
  const { abs, rel, mtimeMs, size } = await resolveVideoSource(userId, relPath);
  options = {
    ...DEFAULT_VIDEO_OPTIONS,
    ...options,
    effects: normalizeEffects(options.effects),
    display: normalizeDisplay(options.display),
    audio: normalizeAudioEffects(options.audio),
  };
  let logoAbsPath: string | null = null;
  if (options.effects.overlay.logoPath) {
    const logo = resolveWorkspacePath(options.effects.overlay.logoPath);
    await assertWorkspacePathAllowed(logo.abs, { forbidInternalDirs: true });
    const logoInfo = await stat(logo.abs).catch(() => null);
    if (!logoInfo?.isFile())
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: `Logo image not found: ${options.effects.overlay.logoPath}`,
      });
    logoAbsPath = logo.abs;
  }
  const probe = await probeFile(abs);
  const decision = decidePipeline(probe, caps, options);
  const mine = [...sessions.values()].filter((s) => s.userId === userId);
  if (mine.length >= MAX_SESSIONS_PER_USER) {
    const oldest = mine.sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) sessions.delete(oldest.id);
  }
  const session: VideoSession = {
    id: randomUUID(),
    userId,
    absPath: abs,
    relPath: rel,
    probe,
    pipeline: decision.kind,
    reason: decision.reason,
    cacheKey: createHash('sha256')
      .update(
        `${abs}:${mtimeMs}:${size}:${decision.kind}:${JSON.stringify({ ...options, display: undefined })}`,
      )
      .digest('hex')
      .slice(0, 32),
    positionSec: 0,
    createdAt: Date.now(),
    options,
    logoAbsPath,
    renditions:
      decision.kind === 'transcode' || decision.kind === 'burn-in'
        ? ladderFor(probe, options.maxHeight)
        : [],
  };
  sessions.set(session.id, session);
  if (session.pipeline !== 'direct') await ensureSegments(session);
  return session;
}

const displayInput = z
  .object({
    aspect: z
      .enum(['default', '16:9', '4:3', '1:1', '16:10', '2.21:1', 'custom'])
      .default('default'),
    customAspect: z
      .number()
      .min(0.1)
      .max(10)
      .default(16 / 9),
    crop: z.enum(['none', '16:9', '16:10', '4:3', '1:1', 'custom']).default('none'),
    customCrop: z
      .number()
      .min(0.1)
      .max(10)
      .default(16 / 9),
    cropRect: z
      .object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        width: z.number().min(0.05).max(1),
        height: z.number().min(0.05).max(1),
      })
      .nullable()
      .default(null),
    fit: z.enum(['fit', 'fill', 'stretch', 'original']).default('fit'),
    zoom: z.number().min(0.25).max(8).default(1),
    panX: z.number().min(-1).max(1).default(0),
    panY: z.number().min(-1).max(1).default(0),
    rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
    flipHorizontal: z.boolean().default(false),
    flipVertical: z.boolean().default(false),
  })
  .prefault({});

const effectsInput = z
  .object({
    sharpen: z.number().min(0).max(2).default(0),
    blur: z.number().min(0).max(20).default(0),
    grain: z.number().min(0).max(100).default(0),
    sepia: z.number().min(0).max(1).default(0),
    invert: z.boolean().default(false),
    posterize: z.number().int().min(0).max(64).default(0),
    threshold: z.number().int().min(0).max(254).default(0),
    chromaKeyEnabled: z.boolean().default(false),
    chromaKeyColour: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#00ff00'),
    chromaKeyTolerance: z.number().min(0.01).max(1).default(0.3),
    chromaKeyBlend: z.number().min(0).max(1).default(0.1),
    motionBlur: z.number().int().min(0).max(16).default(0),
    gradient: z.boolean().default(false),
    edgeDetect: z.boolean().default(false),
    emboss: z.boolean().default(false),
    water: z.boolean().default(false),
    mirror: z.boolean().default(false),
    kaleidoscope: z.boolean().default(false),
    psychedelic: z.boolean().default(false),
    puzzle: z.boolean().default(false),
    detelecine: z.boolean().default(false),
    frameRate: z.number().min(0).max(240).default(0),
    motionInterpolate: z.boolean().default(false),
    toneMap: z.enum(TONE_MAP_CURVES).default('off'),
    customChain: z.string().max(512).default(''),
    colourSpace: z.enum(COLOUR_SPACES).default('off'),
    overlay: z
      .object({
        logoPath: z.string().max(1024).default(''),
        logoPosition: z
          .enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'])
          .default('bottom-right'),
        logoOpacity: z.number().min(0).max(1).default(0.8),
        marqueeText: z.string().max(200).default(''),
        marqueeScroll: z.boolean().default(true),
        marqueeFontSize: z.number().int().min(10).max(96).default(28),
        timecode: z.boolean().default(false),
        scope: z.enum(SCOPE_OVERLAYS).default('off'),
      })
      .prefault({}),
  })
  .prefault({});

const audioInput = z
  .object({
    bypassAll: z.boolean().default(false),
    order: z
      .array(z.enum(AUDIO_STAGES))
      .max(16)
      .default([...AUDIO_STAGES]),
    normalizeEnabled: z.boolean().default(false),
    normalizeTargetLufs: z.number().min(-36).max(-5).default(-14),
    eqEnabled: z.boolean().default(false),
    eqPreset: z.enum(EQ_PRESET_NAMES as [string, ...string[]]).default('flat'),
    eqBands: z.array(z.number().min(-20).max(20)).max(10).default([]),
    preampDb: z.number().min(-20).max(20).default(0),
    compressorEnabled: z.boolean().default(false),
    compressorPreset: z.enum(COMPRESSOR_PRESET_NAMES as [string, ...string[]]).default('night'),
    compThresholdDb: z.number().min(-60).max(0).default(-26),
    compRatio: z.number().min(1).max(20).default(8),
    compAttackMs: z.number().min(0.01).max(2000).default(5),
    compReleaseMs: z.number().min(1).max(9000).default(500),
    compMakeupDb: z.number().min(0).max(24).default(6),
    spatialMode: z.enum(SPATIAL_MODES).default('off'),
    stereoWidth: z.number().min(0).max(2.5).default(1.5),
    crossfeedProfile: z.enum(CROSSFEED_PROFILES).default('cmoy'),
    pitchSemitones: z.number().min(-12).max(12).default(0),
    karaokeEnabled: z.boolean().default(false),
    karaokeStrength: z.number().min(0).max(1).default(0.9),
    dialogueEnabled: z.boolean().default(false),
    replayGainMode: z.enum(REPLAYGAIN_MODES).default('off'),
    replayGainPreventClipping: z.boolean().default(true),
    resampleRate: z.number().int().min(0).max(192000).default(0),
    resampleQuality: z.enum(RESAMPLE_QUALITIES).default('standard'),
    channelMatrixEnabled: z.boolean().default(false),
    channelMatrix: z.array(z.number().min(-2).max(2)).max(16).default([]),
  })
  .prefault({});

const snapshotOptionsInput = z
  .object({
    format: z.enum(SNAPSHOT_FORMATS).default('jpeg'),
    includeSubtitles: z.boolean().default(false),
    includeAdjustments: z.boolean().default(true),
    includeCrop: z.boolean().default(true),
    resolution: z.enum(SNAPSHOT_RESOLUTIONS).default('original'),
    displayWidth: z.number().int().min(16).max(7680).default(1280),
    displayHeight: z.number().int().min(16).max(4320).default(720),
  })
  .prefault({});
const snapshotSaveInput = {
  subtitleIndex: z.number().int().min(0).nullable().default(null),
  directory: z.string().max(512).default(''),
  pattern: z.string().max(200).default('{title}-{time}s'),
  title: z.string().max(300).optional(),
};

export const videoRouter = t.router({
  ...videoAudioProcedures,
  ...videoCastProcedures,
  ...videoExtensionProcedures,
  ...videoHotkeyProcedures,
  ...videoInterfaceProcedures,
  ...videoLibraryProcedures,
  ...videoMetadataProcedures,
  ...videoConvertProcedures,
  ...videoNetworkProcedures,
  ...videoDiscProcedures,
  ...videoMoreProcedures,
  ...videoOpenProcedures,
  ...videoPlaylistProcedures,
  ...videoPreferenceProcedures,
  ...videoHardLimitsProcedures,
  ...videoHomeProcedures,
  ...videoEffectProcedures,
  ...videoMenuProcedures,
  ...videoAccessProcedures,
  ...videoSessionProcedures,
  ...videoAndMoreProcedures,
  ...videoPlaybackDepthProcedures,
  ...videoContainerProcedures,
  ...videoCodecProcedures,
  ...videoAudioCodecProcedures,
  ...videoChapterProcedures,
  ...videoPerformanceProcedures,
  ...videoPipelineProcedures,
  ...videoPrivacyProcedures,
  ...videoRecordingProcedures,
  ...videoSoutProcedures,
  ...videoSubtitleProcedures,
  ...videoStreamingProcedures,
  capabilities: protectedProcedure.query(async () => {
    const [version, encoders] = await Promise.all([
      run([FFMPEG, '-version'], 10_000),
      run([FFMPEG, '-hide_banner', '-encoders'], 10_000),
    ]);
    const has = (name: string) =>
      encoders.stdout.includes(` ${name} `) || encoders.stdout.includes(` ${name}\n`);
    return {
      ffmpeg: version.stdout.split('\n')[0] ?? 'unknown',
      encoders: {
        libx264: has('libx264'),
        libx265: has('libx265'),
        libsvtav1: has('libsvtav1'),
        libvpxVp9: has('libvpx-vp9'),
        aac: has('aac'),
        libopus: has('libopus'),
      },
      pipelines: ['direct', 'remux', 'audio-transcode', 'transcode', 'burn-in'] as PipelineKind[],
    };
  }),
  displayCatalogue: protectedProcedure.query(() => ({
    deinterlaceModes: DEINTERLACE_MODES,
    toneMapCurves: TONE_MAP_CURVES,
    colourSpaces: COLOUR_SPACES,
    scopeOverlays: SCOPE_OVERLAYS,
    defaultDisplay: DEFAULT_DISPLAY,
    defaultEffects: DEFAULT_EFFECTS,
    geometry: 'client-live CSS transform; snapshot applies geometry server-side',
    effects: 'server ffmpeg filter chain; reopening the session applies them',
  })),
  probe: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ ctx, input }) => {
      const { abs } = await resolveVideoSource(ctx.session.user.id, input.path);
      return probeFile(abs);
    }),
  open: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        capabilities: capabilitiesInput,
        options: z
          .object({
            // -1 disables audio entirely (slice 39, §4 video-only playback).
            audioStream: z.number().int().min(-1).nullable().default(null),
            burnSubtitle: z.number().int().min(0).nullable().default(null),
            deinterlace: z.enum(DEINTERLACE_MODES).default('off'),
            effects: effectsInput,
            display: displayInput,
            adjustments: z
              .object({
                brightness: z.number().min(-1).max(1).default(0),
                contrast: z.number().min(0).max(2).default(1),
                saturation: z.number().min(0).max(3).default(1),
                gamma: z.number().min(0.1).max(10).default(1),
                hue: z.number().min(-180).max(180).default(0),
              })
              .prefault({}),
            maxHeight: z.number().int().min(144).max(4320).nullable().default(null),
            audioDelayMs: z.number().int().min(-60000).max(60000).default(0),
            audio: audioInput,
          })
          .prefault({}),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      publicSession(
        await openSession(
          ctx.session.user.id,
          input.path,
          input.capabilities,
          input.options as VideoOptions,
        ),
      ),
    ),
  snapshotCatalogue: protectedProcedure.query(() => ({
    formats: SNAPSHOT_FORMATS,
    resolutions: SNAPSHOT_RESOLUTIONS,
    extractionModes: FRAME_EXTRACTION_MODES,
    maxExtractionFrames: 120,
    naming:
      'sequential {seq} naming in the save folder; collisions bump the sequence, never overwrite',
    clipboard: 'panel copies a PNG frame into the Dockflow clipboard system',
  })),
  snapshot: hostProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        positionSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600),
        display: displayInput.optional(),
        format: z.enum(['jpeg', 'png']).optional(),
        options: snapshotOptionsInput.optional(),
        ...snapshotSaveInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const result = await takeSnapshot(session, {
        positionSec: input.positionSec,
        display: input.display as DisplayState | undefined,
        options: { ...input.options, ...(input.format ? { format: input.format } : {}) },
        subtitleIndex: input.subtitleIndex,
        directory: input.directory,
        pattern: input.pattern,
        title: input.title,
      });
      return { ...result, url: `/api/video/snapshot/${session.id}/${result.name}` };
    }),
  frameExtraction: hostProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        mode: z.enum(FRAME_EXTRACTION_MODES).default('burst'),
        startSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600)
          .default(0),
        endSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600)
          .nullable()
          .default(null),
        count: z.number().int().min(1).max(60).default(5),
        intervalSec: z.number().min(0.04).max(3600).default(1),
        sceneThreshold: z.number().min(0.05).max(0.95).default(0.4),
        display: displayInput.optional(),
        options: snapshotOptionsInput.optional(),
        ...snapshotSaveInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const result = await extractFrames(session, {
        mode: input.mode,
        startSec: input.startSec,
        endSec: input.endSec,
        count: input.count,
        intervalSec: input.intervalSec,
        sceneThreshold: input.sceneThreshold,
        display: input.display as DisplayState | undefined,
        options: input.options,
        subtitleIndex: input.subtitleIndex,
        directory: input.directory,
        pattern: input.pattern,
        title: input.title,
      });
      return {
        mode: result.mode,
        frames: result.frames.map((frame) => ({
          ...frame,
          url: `/api/video/snapshot/${session.id}/${frame.name}`,
        })),
      };
    }),
  storyboard: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      const board = await storyboard(session);
      return { ...board, urlTemplate: `/api/video/storyboard/${session.id}/sb{index}.jpg` };
    }),
  session: protectedProcedure.input(z.object({ id: z.string().uuid() })).query(({ ctx, input }) => {
    const session = sessions.get(input.id);
    if (!session || session.userId !== ctx.session.user.id) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
    }
    return publicSession(session);
  }),
  state: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        positionSec: z
          .number()
          .min(0)
          .max(7 * 24 * 3600),
      }),
    )
    .mutation(({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (!session || session.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown video session' });
      }
      session.positionSec = input.positionSec;
      return { id: session.id, positionSec: session.positionSec };
    }),
  close: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => {
      const session = sessions.get(input.id);
      if (session?.userId === ctx.session.user.id) sessions.delete(input.id);
      return { closed: true };
    }),
});

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.m4s': 'video/iso.segment',
  '.vtt': 'text/vtt',
  '.ass': 'text/x-ssa',
};

/** Plain-HTTP streaming surface: Range direct play, HLS segments, subs. */
export async function handleVideoRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/')) return null;
  const dlna = await handleDlnaRequest(request);
  if (dlna) return dlna;
  const remote = await handleRemoteRequest(request);
  if (remote) return remote;
  const sout = await handleSoutRequest(request);
  if (sout) return sout;
  const network = await handleNetworkRequest(request);
  if (network) return network;
  const capture = await handleCaptureRequest(request);
  if (capture) return capture;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id))) {
    return Response.json({ error: 'host access required' }, { status: 403 });
  }
  const parts = url.pathname.split('/').filter(Boolean); // api, video, kind, id, file?
  const kind = parts[2];
  const video = parts[3] ? sessions.get(parts[3]) : undefined;
  if (!video || video.userId !== session.user.id) {
    return Response.json({ error: 'unknown session' }, { status: 404 });
  }

  if (kind === 'stream') {
    const file = Bun.file(video.absPath);
    const type = MIME[path.extname(video.absPath).toLowerCase()] ?? 'application/octet-stream';
    let mtimeMs = 0;
    try {
      mtimeMs = (await stat(video.absPath)).mtimeMs;
    } catch {
      mtimeMs = 0;
    }
    const resolved = resolveRangeRequest({
      sizeBytes: file.size,
      mtimeMs,
      range: request.headers.get('range'),
      ifRange: request.headers.get('if-range'),
      ifNoneMatch: request.headers.get('if-none-match'),
    });
    const validators = {
      etag: resolved.etag,
      'last-modified': new Date(mtimeMs).toUTCString(),
      'accept-ranges': 'bytes',
    };
    if (resolved.status === 304) return new Response(null, { status: 304, headers: validators });
    if (resolved.status === 416) {
      return new Response(null, {
        status: 416,
        headers: { ...validators, 'content-range': `bytes */${file.size}` },
      });
    }
    if (resolved.status === 200) {
      return new Response(file, { headers: { ...validators, 'content-type': type } });
    }
    return new Response(file.slice(resolved.start, resolved.end + 1), {
      status: 206,
      headers: {
        ...validators,
        'content-type': type,
        'content-range': `bytes ${resolved.start}-${resolved.end}/${file.size}`,
        'content-length': String(resolved.end - resolved.start + 1),
      },
    });
  }

  if (kind === 'snapshot' || kind === 'storyboard') {
    const name = parts[4] ?? '';
    if (
      !/^(snap-\d+(-[0-9a-f]{8})?\.(jpg|png)|scene-[0-9a-f]{8}-\d{3}\.(jpg|png)|sb\d{3}\.jpg)$/.test(
        name,
      )
    )
      return Response.json({ error: 'bad image name' }, { status: 400 });
    const file = Bun.file(
      path.join(CACHE_DIR, video.cacheKey, kind === 'snapshot' ? 'snapshots' : 'storyboard', name),
    );
    if (!(await file.exists())) return Response.json({ error: 'image not ready' }, { status: 404 });
    return new Response(file, {
      headers: {
        'content-type': name.endsWith('.png') ? 'image/png' : 'image/jpeg',
        'cache-control': 'private, max-age=3600',
      },
    });
  }

  if (kind === 'hls') {
    const rel = parts.slice(4).join('/') || 'index.m3u8';
    if (
      !/^(master\.m3u8|index\.m3u8|init\.mp4|seg\d{5}\.m4s|v\d+\/(index\.m3u8|init\.mp4|seg\d{5}\.m4s))$/.test(
        rel,
      )
    ) {
      return Response.json({ error: 'bad segment name' }, { status: 400 });
    }
    const name = rel;
    const outDir = await ensureSegments(video);
    const file = Bun.file(path.join(outDir, rel));
    if (!(await file.exists()))
      return Response.json({ error: 'segment not ready' }, { status: 404 });
    return new Response(file, {
      headers: {
        'content-type': MIME[path.extname(name)] ?? 'application/octet-stream',
        'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=3600',
      },
    });
  }

  if (kind === 'sub') {
    const match = /^(\d+)\.(vtt|ass)$/.exec(parts[4] ?? '');
    if (!match) return Response.json({ error: 'bad subtitle name' }, { status: 400 });
    const streamIndex = Number(match[1]);
    const format = match[2] as 'vtt' | 'ass';
    const cacheFile = path.join(CACHE_DIR, video.cacheKey, `sub-${streamIndex}.${format}`);
    await mkdir(path.dirname(cacheFile), { recursive: true });
    if (!(await Bun.file(cacheFile).exists())) {
      const codec = format === 'vtt' ? 'webvtt' : 'ass';
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          video.absPath,
          '-map',
          `0:${streamIndex}`,
          '-c:s',
          codec,
          cacheFile,
        ],
        120_000,
      );
      if (result.code !== 0) {
        return Response.json(
          { error: `subtitle conversion failed: ${result.stderr.slice(0, 300)}` },
          { status: 422 },
        );
      }
    }
    return new Response(Bun.file(cacheFile), { headers: { 'content-type': MIME[`.${format}`] } });
  }

  if (kind === 'font') {
    // Embedded subtitle font attachment (MKV) for the ASS renderer.
    const streamIndex = Number(parts[4]);
    const stream = video.probe.streams.find(
      (s) => s.index === streamIndex && s.kind === 'attachment',
    );
    if (!stream) return Response.json({ error: 'bad font name' }, { status: 400 });
    const cacheFile = path.join(CACHE_DIR, video.cacheKey, `font-${streamIndex}`);
    await mkdir(path.dirname(cacheFile), { recursive: true });
    if (!(await Bun.file(cacheFile).exists())) {
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          `-dump_attachment:${streamIndex}`,
          cacheFile,
          '-i',
          video.absPath,
          '-t',
          '0',
          '-f',
          'null',
          '-',
        ],
        120_000,
      );
      if (!(await Bun.file(cacheFile).exists()))
        return Response.json(
          { error: `font extraction failed: ${result.stderr.slice(0, 300)}` },
          { status: 422 },
        );
    }
    return new Response(Bun.file(cacheFile), {
      headers: { 'content-type': 'font/ttf', 'cache-control': 'private, max-age=3600' },
    });
  }

  return Response.json({ error: 'not found' }, { status: 404 });
}
 * Video server (docs/plans/video-player.md): ffprobe probing, pipeline
 * decision, ffmpeg HLS segment cache, snapshots/storyboard, tRPC router
 * and the plain-HTTP streaming surface. Implementation is split one
 * function per file under ./video/; this barrel keeps the public API.
export { audioDelayFilter } from './video/audio-delay-filter';
export { decidePipeline } from './video/decide-pipeline';
export { ensureSegments } from './video/ensure-segments';
export { extractFrames } from './video/extract-frames';
export { filterChain } from './video/filter-chain';
export { handleVideoRequest } from './video/handle-video-request';
export { isBitmapSubtitle } from './video/is-bitmap-subtitle';
export { ladderFor } from './video/ladder-for';
export { probeFile } from './video/probe-file';
export { saveSnapshotToFolder } from './video/save-snapshot-to-folder';
export { snapshotFrame } from './video/snapshot-frame';
export type { SnapshotRequest, SnapshotResult } from './video/snapshot-types';
export { storyboard } from './video/storyboard';
export { takeSnapshot } from './video/take-snapshot';
export { videoFilterGraph } from './video/video-filter-graph';
export { videoRouter } from './video/video-router';
export {
  DEFAULT_VIDEO_OPTIONS,
  type PipelineKind,
  type Rendition,
  type VideoAdjustments,
  type VideoOptions,
  type VideoProbe,
  type VideoStreamInfo,
} from './video/video-types';
