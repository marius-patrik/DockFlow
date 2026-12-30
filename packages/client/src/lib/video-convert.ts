/** Video slice 4 pure logic: convert profiles + ffmpeg argv building.
 * Server executes; this module only decides (typed parameters only,
 * never shell strings — plan §7). */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { buildEncodingArgs, type EncodingOptions } from './video-encoding';
import { buildOverlayFilterComplex, type LogoPosition } from './video-recording';

export interface ConvertProfile {
  id: string;
  label: string;
  container: string; // extension without dot
  videoCodec: string | null; // ffmpeg encoder, 'copy', null = none
  audioCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  audioBitrateKbps: number | null;
  maxHeight: number | null;
  fps: number | null;
  preset: string | null;
  faststart: boolean;
}

export const CONVERT_PROFILES: ConvertProfile[] = [
  {
    id: 'mp4-h264',
    label: 'MP4 · H.264 + AAC',
    container: 'mp4',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: 192,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: true,
  },
  {
    id: 'mp4-h264-720',
    label: 'MP4 · H.264 720p',
    container: 'mp4',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 21,
    videoBitrateKbps: null,
    audioBitrateKbps: 160,
    maxHeight: 720,
    fps: null,
    preset: 'medium',
    faststart: true,
  },
  {
    id: 'mkv-h265',
    label: 'MKV · H.265 + Opus',
    container: 'mkv',
    videoCodec: 'libx265',
    audioCodec: 'libopus',
    crf: 24,
    videoBitrateKbps: null,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: false,
  },
  {
    id: 'webm-vp9',
    label: 'WebM · VP9 + Opus',
    container: 'webm',
    videoCodec: 'libvpx-vp9',
    audioCodec: 'libopus',
    crf: 31,
    videoBitrateKbps: 0,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'webm-av1',
    label: 'WebM · AV1 + Opus',
    container: 'webm',
    videoCodec: 'libsvtav1',
    audioCodec: 'libopus',
    crf: 32,
    videoBitrateKbps: null,
    audioBitrateKbps: 128,
    maxHeight: null,
    fps: null,
    preset: '8',
    faststart: false,
  },
  {
    id: 'remux-mkv',
    label: 'MKV · remux (stream copy)',
    container: 'mkv',
    videoCodec: 'copy',
    audioCodec: 'copy',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'remux-mp4',
    label: 'MP4 · remux (stream copy)',
    container: 'mp4',
    videoCodec: 'copy',
    audioCodec: 'copy',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: true,
  },
  {
    id: 'mp3',
    label: 'MP3 · audio only',
    container: 'mp3',
    videoCodec: null,
    audioCodec: 'libmp3lame',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: 320,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'flac',
    label: 'FLAC · audio only',
    container: 'flac',
    videoCodec: null,
    audioCodec: 'flac',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'opus',
    label: 'Opus · audio only',
    container: 'opus',
    videoCodec: null,
    audioCodec: 'libopus',
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: 160,
    maxHeight: null,
    fps: null,
    preset: null,
    faststart: false,
  },
  {
    id: 'gif',
    label: 'GIF · 12 fps 480p',
    container: 'gif',
    videoCodec: 'gif',
    audioCodec: null,
    crf: null,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: 480,
    fps: 12,
    preset: null,
    faststart: false,
  },
  {
    id: 'ts-h264',
    label: 'MPEG-TS · H.264 + AAC',
    container: 'ts',
    videoCodec: 'libx264',
    audioCodec: 'aac',
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: 192,
    maxHeight: null,
    fps: null,
    preset: 'veryfast',
    faststart: false,
  },
  {
    id: 'raw-h264',
    label: 'Raw H.264 elementary stream',
    container: 'h264',
    videoCodec: 'libx264',
    audioCodec: null,
    crf: 20,
    videoBitrateKbps: null,
    audioBitrateKbps: null,
    maxHeight: null,
    fps: null,
    preset: 'medium',
    faststart: false,
  },
];

export function profileById(id: string): ConvertProfile | null {
  return CONVERT_PROFILES.find((p) => p.id === id) ?? null;
}

export interface ConvertOptions extends EncodingOptions {
  startSec?: number | null;
  endSec?: number | null;
  audioStream?: number | null;
  subtitleStream?: number | null; // keep as track when container allows
  burnSubtitle?: number | null; // burn text/bitmap sub (needs re-encode)
  watermarkText?: string | null;
  loudnessNormalize?: boolean;
  twoPass?: boolean;
  keepMetadata?: boolean;
  scaleHeight?: number | null;
  crop?: { w: number; h: number; x: number; y: number } | null;
  padHeight?: number | null;
  /** Absolute stream index of a bitmap subtitle to overlay-burn. */
  burnBitmapSubtitle?: number | null;
  /** Workspace logo image composited over the video (slice 18). */
  logo?: { path: string; position: LogoPosition; opacity: number; scalePct: number } | null;
}

const escFilterPath = (p: string) =>
  p.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
const escDrawText = (t: string) =>
  t.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%');

/** Build ffmpeg argv (without binary) for one convert/extract job.
 * pass: 1|2 for two-pass (videoBitrate required then). */
export function buildConvertArgs(input: {
  inputPath: string;
  outputPath: string;
  profile: ConvertProfile;
  options?: ConvertOptions | undefined;
  pass?: 1 | 2;
  passLogPrefix?: string;
}): string[] {
  const { profile: p, options: o = {} } = input;
  const args: string[] = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostats',
    '-progress',
    'pipe:2',
    '-y',
  ];
  const losslessTrim = p.videoCodec === 'copy' && (o.startSec != null || o.endSec != null);
  if (o.startSec != null && o.startSec > 0) args.push('-ss', String(o.startSec));
  args.push('-i', input.inputPath);
  if (o.logo) args.push('-loop', '1', '-i', o.logo.path);
  if (o.endSec != null && o.endSec > (o.startSec ?? 0))
    args.push('-t', String(o.endSec - (o.startSec ?? 0)));

  const burn = o.burnSubtitle ?? null;
  const filters: string[] = [];
  if (o.crop) filters.push(`crop=${o.crop.w}:${o.crop.h}:${o.crop.x}:${o.crop.y}`);
  const height = o.scaleHeight ?? p.maxHeight;
  if (height && p.videoCodec && p.videoCodec !== 'copy')
    filters.push(`scale=-2:min(${height}\\,ih)`);
  if (o.padHeight && p.videoCodec && p.videoCodec !== 'copy')
    filters.push(`pad=iw:${o.padHeight}:(ow-iw)/2:(oh-ih)/2`);
  if (p.fps) filters.push(`fps=${p.fps}`);
  if (o.watermarkText)
    filters.push(
      `drawtext=text='${escDrawText(o.watermarkText)}':x=w-tw-16:y=h-th-16:fontsize=28:fontcolor=white@0.85:box=1:boxcolor=black@0.4:boxborderw=8`,
    );

  if (p.videoCodec) {
    if (burn !== null && p.videoCodec !== 'copy')
      filters.push(`subtitles='${escFilterPath(input.inputPath)}':si=${burn}`);
    const overlay =
      p.videoCodec !== 'copy' && (o.burnBitmapSubtitle != null || o.logo)
        ? buildOverlayFilterComplex({
            baseFilters: filters,
            bitmapSubtitleStream: o.burnBitmapSubtitle ?? null,
            logo: o.logo
              ? { position: o.logo.position, opacity: o.logo.opacity, scalePct: o.logo.scalePct }
              : null,
          })
        : null;
    if (overlay) {
      args.push('-filter_complex', overlay, '-map', '[vout]');
    } else {
      args.push('-map', '0:v:0');
      if (filters.length && p.videoCodec !== 'copy') args.push('-vf', filters.join(','));
    }
    args.push('-c:v', p.videoCodec);
    if (p.videoCodec !== 'copy' && p.videoCodec !== 'gif') {
      if (input.pass) {
        args.push('-pass', String(input.pass));
        if (input.passLogPrefix) args.push('-passlogfile', input.passLogPrefix);
        if (p.videoBitrateKbps) args.push('-b:v', `${p.videoBitrateKbps}k`);
      } else if (p.crf !== null) {
        args.push('-crf', String(p.crf));
        if (p.videoBitrateKbps !== null) args.push('-b:v', `${p.videoBitrateKbps}k`);
      } else if (p.videoBitrateKbps) args.push('-b:v', `${p.videoBitrateKbps}k`);
      if (p.preset) args.push('-preset', p.preset);
      args.push(
        ...buildEncodingArgs({
          videoCodec: p.videoCodec,
          crf: p.crf,
          videoBitrateKbps: p.videoBitrateKbps,
          options: o,
        }),
      );
      if (p.videoCodec === 'libx265') args.push('-tag:v', 'hvc1');
    }
    if (p.videoCodec === 'gif') args.push('-loop', '0');
  } else {
    args.push('-vn');
  }

  if (p.audioCodec && p.container !== 'h264') {
    args.push('-map', o.audioStream != null ? `0:${o.audioStream}` : '0:a:0?');
    args.push('-c:a', p.audioCodec);
    if (p.audioCodec !== 'copy' && p.audioCodec !== 'flac' && p.audioBitrateKbps)
      args.push('-b:a', `${p.audioBitrateKbps}k`);
    if (o.loudnessNormalize && p.audioCodec !== 'copy')
      args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  } else if (p.videoCodec) {
    args.push('-an');
  }

  if (o.subtitleStream != null && burn === null && p.videoCodec && p.container !== 'h264') {
    args.push('-map', `0:${o.subtitleStream}`);
    args.push(
      '-c:s',
      p.container === 'mp4' ? 'mov_text' : p.container === 'webm' ? 'webvtt' : 'copy',
    );
  }
  if (p.container === 'h264') args.push('-f', 'h264');
  else if (o.keepMetadata === false) args.push('-map_metadata', '-1');
  else args.push('-map_metadata', '0', '-map_chapters', '0');
  if (o.fragmentedMp4 && input.pass !== 1)
    args.push('-movflags', '+frag_keyframe+empty_moov+default_base_moof');
  else if (p.faststart && input.pass !== 1) args.push('-movflags', '+faststart');
  if (losslessTrim) args.push('-avoid_negative_ts', 'make_zero');
  if (input.pass === 1) args.push('-f', 'null', '/dev/null');
  else args.push(input.outputPath);
  return args;
}

/** Extract frames / subtitles / audio single-purpose argv. */
export function buildExtractArgs(input: {
  inputPath: string;
  outputPath: string;
  kind: 'frames' | 'subtitle' | 'audio';
  streamIndex?: number | null;
  everySec?: number;
  format?: string;
}): string[] {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', input.inputPath];
  if (input.kind === 'frames') {
    args.push('-vf', `fps=1/${Math.max(1, input.everySec ?? 10)}`, '-q:v', '2', input.outputPath);
  } else if (input.kind === 'subtitle') {
    const codec = input.format === 'ass' ? 'ass' : input.format === 'vtt' ? 'webvtt' : 'srt';
    args.push('-map', `0:${input.streamIndex ?? 0}`, '-c:s', codec, input.outputPath);
  } else {
    args.push(
      '-map',
      input.streamIndex != null ? `0:${input.streamIndex}` : '0:a:0',
      '-c:a',
      'copy',
      input.outputPath,
    );
  }
  return args;
}

/** Concat demuxer list file content (paths single-quote escaped). */
export function concatListContent(absPaths: string[]): string {
  return absPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n';
}

export function outputNameFor(sourceName: string, profile: ConvertProfile, suffix = ''): string {
  const base =
    sourceName
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w\- ]+/g, '_')
      .trim() || 'video';
  return `${base}${suffix}.${profile.container}`;
}

/** Parse ffmpeg -progress pipe output chunk for out_time. */
export function parseProgressSec(chunk: string): number | null {
  const m = /out_time_ms=(\d+)/.exec(chunk) ?? /out_time=(\d+):(\d+):([\d.]+)/.exec(chunk);
  if (!m) return null;
  if (m.length === 2) return Number(m[1]) / 1_000_000;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export const SOUT_SCHEMES = ['rtmp', 'rtmps', 'srt', 'udp', 'rtp'] as const;
export function validateSoutUrl(url: string): { ok: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    ignoreCaughtError(
      'validate sout url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, reason: 'Not a valid URL' };
  }
  const scheme = parsed.protocol.replace(':', '');
  if (!(SOUT_SCHEMES as readonly string[]).includes(scheme))
    return {
      ok: false,
      reason: `Scheme ${scheme} not supported for stream-out (rtmp/rtmps/srt/udp/rtp)`,
    };
  if (!parsed.hostname) return { ok: false, reason: 'Missing destination host' };
  return { ok: true };
}
