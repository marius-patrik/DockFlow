/**
 * Music slice 28: formats & codecs engine
 * (.agents/notes/plans/music-formats.md). Pure data + decisions: the format
 * catalogue with playback routes, quality badges, transcode
 * profiles, adaptive-quality choice, CUE-sheet virtual tracks,
 * chapter normalisation, and channel-layout/downmix decisions.
 * Server probing/rendering lives in packages/server/src/music-formats.ts.
 */
export type PlaybackRoute = 'native' | 'transcode' | 'render' | 'status';
export interface AudioFormat {
  id: string;
  label: string;
  extensions: string[];
  mime: string;
  /** ffprobe codec_name values that identify this format. */
  codecs: string[];
  lossless: boolean;
  route: PlaybackRoute;
  note: string;
}
export const AUDIO_FORMATS: AudioFormat[] = [
  {
    id: 'mp3',
    label: 'MP3',
    extensions: ['mp3'],
    mime: 'audio/mpeg',
    codecs: ['mp3'],
    lossless: false,
    route: 'native',
    note: 'Browser-native.',
  },
  {
    id: 'aac',
    label: 'AAC / M4A',
    extensions: ['m4a', 'aac', 'mp4'],
    mime: 'audio/mp4',
    codecs: ['aac'],
    lossless: false,
    route: 'native',
    note: 'Browser-native.',
  },
  {
    id: 'alac',
    label: 'ALAC',
    extensions: ['m4a'],
    mime: 'audio/mp4',
    codecs: ['alac'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode outside Safari.',
  },
  {
    id: 'flac',
    label: 'FLAC',
    extensions: ['flac'],
    mime: 'audio/flac',
    codecs: ['flac'],
    lossless: true,
    route: 'native',
    note: 'Browser-native incl. 24-bit/192 kHz.',
  },
  {
    id: 'wav',
    label: 'WAV',
    extensions: ['wav', 'wave'],
    mime: 'audio/wav',
    codecs: ['pcm_s16le', 'pcm_s24le', 'pcm_s32le', 'pcm_f32le', 'pcm_u8'],
    lossless: true,
    route: 'native',
    note: 'Browser-native PCM.',
  },
  {
    id: 'aiff',
    label: 'AIFF',
    extensions: ['aiff', 'aif'],
    mime: 'audio/aiff',
    codecs: ['pcm_s16be', 'pcm_s24be', 'pcm_s32be'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode outside Safari.',
  },
  {
    id: 'vorbis',
    label: 'Ogg Vorbis',
    extensions: ['ogg', 'oga'],
    mime: 'audio/ogg',
    codecs: ['vorbis'],
    lossless: false,
    route: 'native',
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'opus',
    label: 'Opus',
    extensions: ['opus', 'ogg'],
    mime: 'audio/opus',
    codecs: ['opus'],
    lossless: false,
    route: 'native',
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'webm',
    label: 'WebM audio',
    extensions: ['webm'],
    mime: 'audio/webm',
    codecs: ['opus', 'vorbis'],
    lossless: false,
    route: 'native',
    note: 'Browser-native outside Safari.',
  },
  {
    id: 'wma',
    label: 'WMA',
    extensions: ['wma', 'asf'],
    mime: 'audio/x-ms-wma',
    codecs: ['wmav1', 'wmav2', 'wmapro', 'wmalossless'],
    lossless: false,
    route: 'transcode',
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'ape',
    label: "APE / Monkey's Audio",
    extensions: ['ape'],
    mime: 'audio/x-ape',
    codecs: ['ape'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'musepack',
    label: 'Musepack',
    extensions: ['mpc', 'mp+', 'mpp'],
    mime: 'audio/x-musepack',
    codecs: ['mpc7', 'mpc8'],
    lossless: false,
    route: 'transcode',
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'wavpack',
    label: 'WavPack',
    extensions: ['wv'],
    mime: 'audio/x-wavpack',
    codecs: ['wavpack'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'tak',
    label: 'TAK',
    extensions: ['tak'],
    mime: 'audio/x-tak',
    codecs: ['tak'],
    lossless: true,
    route: 'status',
    note: 'Decode depends on the ffmpeg build; stated, never faked.',
  },
  {
    id: 'tta',
    label: 'TTA',
    extensions: ['tta'],
    mime: 'audio/x-tta',
    codecs: ['tta'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode via ffmpeg.',
  },
  {
    id: 'dsd',
    label: 'DSD (DSF/DFF)',
    extensions: ['dsf', 'dff'],
    mime: 'audio/x-dsd',
    codecs: ['dsd_lsbf', 'dsd_msbf', 'dsd_lsbf_planar', 'dsd_msbf_planar'],
    lossless: true,
    route: 'transcode',
    note: 'Server transcode to PCM via ffmpeg.',
  },
  {
    id: 'midi',
    label: 'MIDI',
    extensions: ['mid', 'midi', 'kar'],
    mime: 'audio/midi',
    codecs: ['midi'],
    lossless: false,
    route: 'render',
    note: 'Needs a server synth (dependency decision).',
  },
  {
    id: 'tracker',
    label: 'Tracker module',
    extensions: ['mod', 'xm', 'it', 's3m'],
    mime: 'audio/x-mod',
    codecs: ['mod', 'xm', 'it', 's3m'],
    lossless: false,
    route: 'render',
    note: 'Needs a server module renderer (dependency decision).',
  },
  {
    id: 'cue',
    label: 'CUE sheet album',
    extensions: ['cue'],
    mime: 'text/plain',
    codecs: [],
    lossless: true,
    route: 'status',
    note: 'Virtual tracks parsed; import wiring is the follow-up.',
  },
];
export const byId = new Map(AUDIO_FORMATS.map((format) => [format.id, format]));
export interface QualityBadge {
  kind: 'hi-res-lossless' | 'lossless' | 'lossy' | 'unknown';
  label: string;
  hiRes: boolean;
}
export interface TranscodeProfile {
  id: string;
  label: string;
  codec: 'copy' | 'libopus' | 'aac' | 'libmp3lame';
  bitrateKbps: number | null;
  extension: string;
  mime: string;
}
const profile = (
  id: string,
  label: string,
  codec: TranscodeProfile['codec'],
  bitrateKbps: number | null,
  extension: string,
  mime: string,
): TranscodeProfile => ({ id, label, codec, bitrateKbps, extension, mime });
export const TRANSCODE_PROFILES: TranscodeProfile[] = [
  profile('original', 'Original', 'copy', null, '', ''),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`opus-${kbps}`, `Opus ${kbps} kbps`, 'libopus', kbps, 'opus', 'audio/opus'),
  ),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`aac-${kbps}`, `AAC ${kbps} kbps`, 'aac', kbps, 'm4a', 'audio/mp4'),
  ),
  ...[320, 256, 192, 128, 96].map((kbps) =>
    profile(`mp3-${kbps}`, `MP3 ${kbps} kbps`, 'libmp3lame', kbps, 'mp3', 'audio/mpeg'),
  ),
];
export interface TranscodePlan {
  profile: TranscodeProfile;
  ffmpegArgs: string[];
  estimatedBytes: number | null;
  warning: string | null;
}
export interface CueTrack {
  number: number;
  title: string;
  performer: string;
  startMs: number;
  endMs: number | null;
}
export interface CueSheet {
  album: string;
  performer: string;
  file: string;
  tracks: CueTrack[];
}
export interface AudioChapter {
  title: string;
  startMs: number;
  endMs: number | null;
}
