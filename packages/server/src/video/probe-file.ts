/** ffprobe probing with cache (split from ../video.ts). */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { probeCacheFresh } from '@dockflow/client/lib/probe-cache-fresh';
import { probeCacheKey } from '@dockflow/client/lib/probe-cache-key';
import type { ProbeCacheStamp } from '@dockflow/client/lib/video-pipeline';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { parseFrameRate } from './parse-frame-rate';
import { FFPROBE, run } from './session-store';
import { type VideoProbe, type VideoStreamInfo } from './video-types';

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
  } catch (error) {
    ignoreCaughtError(
      'probe file',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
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
