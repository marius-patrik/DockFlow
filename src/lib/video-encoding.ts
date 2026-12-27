/** Video slice 32 pure logic: §35 encoding/muxing matrix catalogue
 * + advanced encoder option validation/argv. Server executes;
 * this module only decides (typed parameters, never shell strings). */

export type RateControl = 'crf' | 'abr' | 'cbr';

export interface MuxerEntry {
  id: string;
  label: string;
  container: string;
  ffmpegFormat: string | null; // null = infer from extension
  carriesAudio: boolean;
  carriesSubtitles: boolean;
}

export const MUXERS: MuxerEntry[] = [
  {
    id: 'mp4',
    label: 'MP4',
    container: 'mp4',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: true,
  },
  {
    id: 'mkv',
    label: 'MKV',
    container: 'mkv',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: true,
  },
  {
    id: 'webm',
    label: 'WebM',
    container: 'webm',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: true,
  },
  {
    id: 'mpeg-ts',
    label: 'MPEG-TS',
    container: 'ts',
    ffmpegFormat: 'mpegts',
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'mpeg-ps',
    label: 'MPEG-PS',
    container: 'mpg',
    ffmpegFormat: 'mpeg',
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'ogg',
    label: 'Ogg',
    container: 'ogg',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'avi',
    label: 'AVI',
    container: 'avi',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'flv',
    label: 'FLV',
    container: 'flv',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'wav',
    label: 'WAV',
    container: 'wav',
    ffmpegFormat: null,
    carriesAudio: true,
    carriesSubtitles: false,
  },
  {
    id: 'raw',
    label: 'Raw elementary stream',
    container: 'h264',
    ffmpegFormat: 'h264',
    carriesAudio: false,
    carriesSubtitles: false,
  },
];

const X264_PRESETS = [
  'ultrafast',
  'superfast',
  'veryfast',
  'faster',
  'fast',
  'medium',
  'slow',
  'slower',
  'veryslow',
  'placebo',
];
const X264_TUNES = [
  'film',
  'animation',
  'grain',
  'stillimage',
  'psnr',
  'ssim',
  'fastdecode',
  'zerolatency',
];

export interface EncoderEntry {
  id: string;
  label: string;
  ffmpeg: string;
  presets: string[];
  tunes: string[];
  profiles: string[];
  rateControls: RateControl[];
  supportsBFrames: boolean;
}

export const VIDEO_ENCODERS: EncoderEntry[] = [
  {
    id: 'x264',
    label: 'H.264 (x264)',
    ffmpeg: 'libx264',
    presets: X264_PRESETS,
    tunes: X264_TUNES,
    profiles: ['baseline', 'main', 'high', 'high10', 'high422', 'high444'],
    rateControls: ['crf', 'abr', 'cbr'],
    supportsBFrames: true,
  },
  {
    id: 'x265',
    label: 'H.265 (x265)',
    ffmpeg: 'libx265',
    presets: X264_PRESETS,
    tunes: ['psnr', 'ssim', 'grain', 'zerolatency', 'fastdecode', 'animation'],
    profiles: ['main', 'main10', 'main12', 'main422-10', 'main444-10'],
    rateControls: ['crf', 'abr', 'cbr'],
    supportsBFrames: true,
  },
  {
    id: 'svt-av1',
    label: 'AV1 (SVT-AV1)',
    ffmpeg: 'libsvtav1',
    presets: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'],
    tunes: [],
    profiles: ['main', 'high', 'professional'],
    rateControls: ['crf', 'abr', 'cbr'],
    supportsBFrames: false,
  },
  {
    id: 'vp9',
    label: 'VP9',
    ffmpeg: 'libvpx-vp9',
    presets: [],
    tunes: [],
    profiles: ['0', '1', '2', '3'],
    rateControls: ['crf', 'abr', 'cbr'],
    supportsBFrames: false,
  },
  {
    id: 'vp8',
    label: 'VP8',
    ffmpeg: 'libvpx',
    presets: [],
    tunes: [],
    profiles: [],
    rateControls: ['crf', 'abr', 'cbr'],
    supportsBFrames: false,
  },
  {
    id: 'mpeg4',
    label: 'MPEG-4 Part 2',
    ffmpeg: 'mpeg4',
    presets: [],
    tunes: [],
    profiles: ['simple', 'advanced-simple'],
    rateControls: ['abr', 'cbr'],
    supportsBFrames: true,
  },
  {
    id: 'mpeg2',
    label: 'MPEG-2',
    ffmpeg: 'mpeg2video',
    presets: [],
    tunes: [],
    profiles: ['simple', 'main', 'high'],
    rateControls: ['abr', 'cbr'],
    supportsBFrames: true,
  },
  {
    id: 'mjpeg',
    label: 'MJPEG',
    ffmpeg: 'mjpeg',
    presets: [],
    tunes: [],
    profiles: [],
    rateControls: ['abr', 'cbr'],
    supportsBFrames: false,
  },
  {
    id: 'prores',
    label: 'ProRes',
    ffmpeg: 'prores_ks',
    presets: [],
    tunes: [],
    profiles: ['proxy', 'lt', 'standard', 'hq', '4444', '4444xq'],
    rateControls: ['abr'],
    supportsBFrames: false,
  },
];

export function encoderByFfmpeg(name: string | null): EncoderEntry | null {
  return VIDEO_ENCODERS.find((e) => e.ffmpeg === name) ?? null;
}
export function muxerByContainer(container: string): MuxerEntry | null {
  return MUXERS.find((m) => m.container === container) ?? null;
}

export interface EncodingOptions {
  rateControl?: RateControl | null;
  maxrateKbps?: number | null;
  bufsizeKbps?: number | null;
  gopFrames?: number | null;
  bFrames?: number | null;
  tune?: string | null;
  encoderProfile?: string | null;
  encoderLevel?: string | null;
  fragmentedMp4?: boolean;
}

export function validateEncodingOptions(input: {
  videoCodec: string | null;
  container: string;
  crf: number | null;
  videoBitrateKbps: number | null;
  preset: string | null;
  options: EncodingOptions;
}): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const o = input.options;
  const enc = encoderByFfmpeg(input.videoCodec);
  if (input.videoCodec && input.videoCodec !== 'copy' && input.videoCodec !== 'gif' && !enc)
    errors.push(`Unknown video encoder: ${input.videoCodec}`);
  if (enc && input.preset && enc.presets.length && !enc.presets.includes(input.preset))
    errors.push(
      `Preset ${input.preset} not valid for ${enc.label} (allowed: ${enc.presets.join(', ')})`,
    );
  if (enc && o.tune && !enc.tunes.includes(o.tune))
    errors.push(
      enc.tunes.length
        ? `Tune ${o.tune} not valid for ${enc.label} (allowed: ${enc.tunes.join(', ')})`
        : `${enc.label} has no tune option`,
    );
  if (enc && o.encoderProfile && !enc.profiles.includes(o.encoderProfile))
    errors.push(
      enc.profiles.length
        ? `Profile ${o.encoderProfile} not valid for ${enc.label} (allowed: ${enc.profiles.join(', ')})`
        : `${enc.label} has no profile option`,
    );
  if (o.encoderLevel && !/^\d+(\.\d+)?$/.test(o.encoderLevel))
    errors.push(`Encoder level must look like 4.1, got ${o.encoderLevel}`);
  const mode = o.rateControl ?? (input.crf !== null ? 'crf' : 'abr');
  if (enc && o.rateControl && !enc.rateControls.includes(o.rateControl))
    errors.push(`${enc.label} does not support ${o.rateControl.toUpperCase()} rate control`);
  if ((mode === 'abr' || mode === 'cbr') && enc && !input.videoBitrateKbps)
    errors.push(`${mode.toUpperCase()} rate control needs a video bitrate`);
  if (mode === 'crf' && enc && input.crf === null && o.rateControl === 'crf')
    errors.push('CRF rate control needs a CRF value');
  if (o.maxrateKbps != null && o.maxrateKbps <= 0) errors.push('Maxrate must be positive');
  if (o.bufsizeKbps != null && o.bufsizeKbps <= 0) errors.push('Bufsize must be positive');
  if (o.maxrateKbps != null && !o.bufsizeKbps)
    warnings.push('Maxrate without bufsize: bufsize defaults to 2× maxrate');
  if (o.gopFrames != null && (o.gopFrames < 1 || o.gopFrames > 1000))
    errors.push('GOP keyframe interval must be 1–1000 frames');
  if (o.bFrames != null) {
    if (o.bFrames < 0 || o.bFrames > 16) errors.push('B-frames must be 0–16');
    if (enc && !enc.supportsBFrames && o.bFrames > 0)
      errors.push(`${enc.label} has no B-frames; set B-frames to 0`);
  }
  if (o.fragmentedMp4 && input.container !== 'mp4' && input.container !== 'mov')
    errors.push('Fragmented MP4 output needs an MP4/MOV container');
  if (input.container === 'h264' && input.videoCodec !== 'libx264' && input.videoCodec !== 'copy')
    errors.push('Raw .h264 output needs the x264 encoder (or stream copy)');
  return { ok: errors.length === 0, errors, warnings };
}

/** Advanced encoder argv (rate control caps, GOP, B-frames, tune,
 * profile/level). Base -crf/-b:v stay in buildConvertArgs; CBR and
 * maxrate/bufsize shaping lives here. */
export function buildEncodingArgs(input: {
  videoCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  options: EncodingOptions;
}): string[] {
  const o = input.options;
  const args: string[] = [];
  if (!input.videoCodec || input.videoCodec === 'copy' || input.videoCodec === 'gif') return args;
  const mode = o.rateControl ?? (input.crf !== null ? 'crf' : 'abr');
  const bitrate = input.videoBitrateKbps;
  if (mode === 'cbr' && bitrate) {
    args.push('-minrate', `${bitrate}k`, '-maxrate', `${bitrate}k`);
    args.push('-bufsize', `${o.bufsizeKbps ?? bitrate * 2}k`);
    if (input.videoCodec === 'libx264') args.push('-x264-params', 'nal-hrd=cbr');
  } else if (o.maxrateKbps) {
    args.push(
      '-maxrate',
      `${o.maxrateKbps}k`,
      '-bufsize',
      `${o.bufsizeKbps ?? o.maxrateKbps * 2}k`,
    );
  } else if (o.bufsizeKbps) {
    args.push('-bufsize', `${o.bufsizeKbps}k`);
  }
  if (o.gopFrames != null) args.push('-g', String(o.gopFrames), '-keyint_min', String(o.gopFrames));
  if (o.bFrames != null) args.push('-bf', String(o.bFrames));
  if (o.tune) args.push('-tune', o.tune);
  if (o.encoderProfile) args.push('-profile:v', o.encoderProfile);
  if (o.encoderLevel) args.push('-level', o.encoderLevel);
  return args;
}
