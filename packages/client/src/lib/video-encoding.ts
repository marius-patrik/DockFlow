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
