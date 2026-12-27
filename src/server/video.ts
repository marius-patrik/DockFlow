import { createHash, randomUUID } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { auth } from './auth';
import { hasHostAccess } from './host-access';
import { hostProcedure, protectedProcedure, t } from './procedure';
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

export interface VideoStreamInfo {
  index: number;
  kind: 'video' | 'audio' | 'subtitle' | 'attachment' | 'data';
  codec: string;
  width: number | null;
  height: number | null;
  channels: number | null;
  language: string | null;
  title: string | null;
  isDefault: boolean;
  isForced: boolean;
}

export interface VideoProbe {
  container: string;
  extension: string;
  durationSec: number | null;
  bitrate: number | null;
  streams: VideoStreamInfo[];
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  tags: Record<string, string>;
}

export type PipelineKind = 'direct' | 'remux' | 'audio-transcode' | 'transcode';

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
  width?: number;
  height?: number;
  channels?: number;
  disposition?: { default?: number; forced?: number; attached_pic?: number };
  tags?: Record<string, string>;
}

export async function probeFile(absPath: string): Promise<VideoProbe> {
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
      width: stream.width ?? null,
      height: stream.height ?? null,
      channels: stream.channels ?? null,
      language: stream.tags?.language ?? null,
      title: stream.tags?.title ?? null,
      isDefault: stream.disposition?.default === 1,
      isForced: stream.disposition?.forced === 1,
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
): { kind: PipelineKind; reason: string } {
  const video = probe.streams.find((s) => s.kind === 'video');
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

function ffmpegArgs(session: VideoSession, outDir: string): string[] {
  const probe = session.probe;
  const video = probe.streams.find((s) => s.kind === 'video');
  const audio =
    probe.streams.find((s) => s.kind === 'audio' && s.isDefault) ??
    probe.streams.find((s) => s.kind === 'audio');
  const args = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-i', session.absPath];
  if (video) args.push('-map', `0:${video.index}`);
  if (audio) args.push('-map', `0:${audio.index}`);
  if (session.pipeline === 'transcode') {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');
  } else {
    args.push('-c:v', 'copy');
  }
  if (audio) {
    if (session.pipeline === 'remux' && (audio.codec === 'aac' || audio.codec === 'mp3')) {
      args.push('-c:a', 'copy');
    } else {
      args.push('-c:a', 'aac', '-b:a', '192k', '-ac', '2');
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

/** Start (or join) the segment job for a session; resolves when playable. */
export async function ensureSegments(session: VideoSession): Promise<string> {
  const outDir = path.join(CACHE_DIR, session.cacheKey);
  await mkdir(outDir, { recursive: true });
  const playlist = path.join(outDir, 'index.m3u8');
  if (await Bun.file(path.join(outDir, '.complete')).exists()) return outDir;
  let job = segmentJobs.get(session.cacheKey);
  if (!job) {
    job = (async () => {
      const result = await run(ffmpegArgs(session, outDir), 6 * 60 * 60 * 1000);
      if (result.code !== 0)
        throw new Error(`ffmpeg segmenting failed: ${result.stderr.slice(0, 500)}`);
      await Bun.write(path.join(outDir, '.complete'), new Date().toISOString());
    })();
    segmentJobs.set(session.cacheKey, job);
    job.catch(() => segmentJobs.delete(session.cacheKey));
  }
  // Playable once the playlist + init + first segment exist; the job
  // keeps segmenting ahead of the playhead (remux is near-instant,
  // transcode runs faster than realtime at slice-1 rungs or buffers).
  for (let attempt = 0; attempt < 600; attempt++) {
    if (
      (await Bun.file(playlist).exists()) &&
      (await Bun.file(path.join(outDir, 'seg00000.m4s')).exists())
    ) {
      return outDir;
    }
    await Bun.sleep(200);
  }
  throw new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Segmenting did not produce a playable playlist',
  });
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
    manifestUrl: session.pipeline === 'direct' ? null : `/api/video/hls/${session.id}/index.m3u8`,
    streamUrl: session.pipeline === 'direct' ? `/api/video/stream/${session.id}` : null,
    subtitles,
    positionSec: session.positionSec,
  };
}

async function openSession(
  userId: string,
  relPath: string,
  caps: Capabilities,
): Promise<VideoSession> {
  const { abs, rel } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  const probe = await probeFile(abs);
  const decision = decidePipeline(probe, caps);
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
      .update(`${abs}:${info.mtimeMs}:${info.size}:${decision.kind}`)
      .digest('hex')
      .slice(0, 32),
    positionSec: 0,
    createdAt: Date.now(),
  };
  sessions.set(session.id, session);
  if (session.pipeline !== 'direct') await ensureSegments(session);
  return session;
}

export const videoRouter = t.router({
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
      pipelines: ['direct', 'remux', 'audio-transcode', 'transcode'] as PipelineKind[],
    };
  }),
  probe: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs } = resolveWorkspacePath(input.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      return probeFile(abs);
    }),
  open: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024), capabilities: capabilitiesInput }))
    .mutation(async ({ ctx, input }) =>
      publicSession(await openSession(ctx.session.user.id, input.path, input.capabilities)),
    ),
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
  const session = await auth.api.getSession({ headers: request.headers });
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
    const range = request.headers.get('range');
    const type = MIME[path.extname(video.absPath).toLowerCase()] ?? 'application/octet-stream';
    if (!range) {
      return new Response(file, { headers: { 'content-type': type, 'accept-ranges': 'bytes' } });
    }
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match?.[1] ? Number(match[1]) : 0;
    const end = match?.[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
    if (start > end || start >= file.size) {
      return new Response(null, {
        status: 416,
        headers: { 'content-range': `bytes */${file.size}` },
      });
    }
    return new Response(file.slice(start, end + 1), {
      status: 206,
      headers: {
        'content-type': type,
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${file.size}`,
        'content-length': String(end - start + 1),
      },
    });
  }

  if (kind === 'hls') {
    const name = parts[4] ?? 'index.m3u8';
    if (!/^(index\.m3u8|init\.mp4|seg\d{5}\.m4s)$/.test(name)) {
      return Response.json({ error: 'bad segment name' }, { status: 400 });
    }
    const outDir = await ensureSegments(video);
    const file = Bun.file(path.join(outDir, name));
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

  return Response.json({ error: 'not found' }, { status: 404 });
}
