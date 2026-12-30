/**
 * Audio codecs & tracks engine (VLC parity §4, slice 39): the single
 * catalogue of every audio codec family the player decodes (direct in
 * the client where it can, otherwise by transparent server transcode
 * to AAC), plus pure classification/planning decisions over ffprobe
 * stream facts: channel layout + downmix, sample-rate/bit-depth
 * handling, track labels + default/language selection rules, external
 * (dub/commentary) audio delay, ReplayGain application and bitstream
 * passthrough status. No DOM, no filesystem: unit-tested, shared by
 * server procedures and the Audio codecs sidebar section. The §10
 * effects chain (packages/client/src/lib/video-audio.ts) still owns EQ/loudness/etc.;
 * this engine explains and predicts the decode/track decisions.
 */

export type AudioCodecStatus = 'playable' | 'partial' | 'status-only';

/** How often a browser client decodes this codec without the server. */
export type AudioClientDirect = 'common' | 'sometimes' | 'never';

export interface AudioCodecEntry {
  id: string;
  label: string;
  /** ffprobe `codec_name` tokens that identify this family. */
  probeNames: string[];
  profiles: string[];
  lossless: boolean;
  /** Object-based audio (Atmos / DTS:X) rides on this family. */
  objectBased: boolean;
  status: AudioCodecStatus;
  clientDirect: AudioClientDirect;
  /** What the server transcodes to when the client cannot decode. */
  transcodeTarget: string;
  note: string;
}

const entry = (
  id: string,
  label: string,
  probeNames: string[],
  profiles: string[],
  lossless: boolean,
  objectBased: boolean,
  status: AudioCodecStatus,
  clientDirect: AudioClientDirect,
  note: string,
): AudioCodecEntry => ({
  id,
  label,
  probeNames,
  profiles,
  lossless,
  objectBased,
  status,
  clientDirect,
  transcodeTarget: 'AAC-LC stereo (or Opus where the client probes it)',
  note,
});

export const AUDIO_CODECS: AudioCodecEntry[] = [
  entry(
    'aac',
    'AAC',
    ['aac'],
    ['LC', 'HE-AAC v1 (SBR)', 'HE-AAC v2 (SBR+PS)', 'Main', 'SSR', 'LTP', 'xHE-AAC/USAC (status)'],
    false,
    false,
    'partial',
    'common',
    'AAC-LC and HE-AAC v1/v2 play direct in the client; xHE-AAC/USAC is status-stated and transcodes server-side where ffmpeg decodes it.',
  ),
  entry(
    'mp3',
    'MP3',
    ['mp3', 'mp3float'],
    ['MPEG-1 Layer III', 'MPEG-2/2.5 LSF'],
    false,
    false,
    'playable',
    'common',
    'MP3 plays direct in the client at every sample rate.',
  ),
  entry(
    'mp2',
    'MP2',
    ['mp2', 'mp2float'],
    ['MPEG-1 Layer II', 'MPEG-2 Layer II'],
    false,
    false,
    'playable',
    'sometimes',
    'Broadcast/DVD MP2 direct where the client probes it, otherwise transparent server transcode.',
  ),
  entry(
    'opus',
    'Opus',
    ['opus'],
    ['Opus (CELT/SILK hybrid)'],
    false,
    false,
    'playable',
    'common',
    'Opus plays direct in the client, mono through 7.1 (family-1 mapping).',
  ),
  entry(
    'vorbis',
    'Vorbis',
    ['vorbis'],
    ['Vorbis I'],
    false,
    false,
    'playable',
    'sometimes',
    'Ogg/WebM Vorbis direct where the client still decodes it, otherwise server transcode.',
  ),
  entry(
    'flac',
    'FLAC',
    ['flac'],
    ['FLAC (16/24-bit)'],
    true,
    false,
    'playable',
    'sometimes',
    'Lossless FLAC direct where the client probes it; otherwise server transcode keeps the master untouched.',
  ),
  entry(
    'alac',
    'ALAC',
    ['alac'],
    ['Apple Lossless (16/20/24/32-bit)'],
    true,
    false,
    'playable',
    'sometimes',
    'ALAC direct in Safari-family clients, otherwise transparent server transcode.',
  ),
  entry(
    'ac3',
    'AC-3 (Dolby Digital)',
    ['ac3'],
    ['AC-3 1.0–5.1'],
    false,
    false,
    'playable',
    'sometimes',
    'AC-3 direct only where the client probes Dolby decode (§30); otherwise server transcode with downmix.',
  ),
  entry(
    'eac3',
    'E-AC-3 (Dolby Digital Plus)',
    ['eac3'],
    ['E-AC-3', 'E-AC-3 + Atmos JOC (object status)'],
    false,
    true,
    'partial',
    'sometimes',
    'E-AC-3 core transcodes server-side (or direct where probed); Atmos JOC objects are status-stated, the channel core plays.',
  ),
  entry(
    'dts',
    'DTS / DTS-HD MA / DTS:X',
    ['dts'],
    ['DTS core', 'DTS-ES', 'DTS-HD HRA', 'DTS-HD MA (lossless)', 'DTS:X (object status)'],
    true,
    true,
    'partial',
    'never',
    'Status: no browser decodes DTS; the server decodes core/HD-MA where ffmpeg carries it and transcodes, DTS:X objects are stated, the bed plays (§30).',
  ),
  entry(
    'truehd',
    'TrueHD / Atmos',
    ['truehd', 'mlp'],
    ['Dolby TrueHD (lossless)', 'MLP', 'TrueHD + Atmos (object status)'],
    true,
    true,
    'partial',
    'never',
    'Status: TrueHD/MLP decodes server-side to the channel bed; Atmos objects need a licensed renderer (§30), stated not silently dropped.',
  ),
  entry(
    'pcm',
    'PCM',
    [
      'pcm_s16le',
      'pcm_s16be',
      'pcm_s24le',
      'pcm_s24be',
      'pcm_s32le',
      'pcm_s32be',
      'pcm_f32le',
      'pcm_f64le',
      'pcm_u8',
      'pcm_s8',
      'pcm_alaw',
      'pcm_mulaw',
      'pcm_bluray',
      'pcm_dvd',
    ],
    ['8/16/24/32-bit integer', '32/64-bit float', 'A-law / µ-law', 'Blu-ray/DVD PCM'],
    true,
    false,
    'playable',
    'sometimes',
    'PCM at every depth/rate transcodes server-side (or direct in WAV where probed); A-law/µ-law telephony PCM included.',
  ),
  entry(
    'adpcm',
    'ADPCM',
    [
      'adpcm_ima_wav',
      'adpcm_ima_qt',
      'adpcm_ms',
      'adpcm_yamaha',
      'adpcm_swf',
      'adpcm_g726',
      'adpcm_g722',
    ],
    ['IMA WAV/QT', 'Microsoft', 'Yamaha', 'SWF', 'G.726', 'G.722'],
    false,
    false,
    'playable',
    'never',
    'ADPCM variants (games, legacy WAV/QuickTime, telephony) transcode server-side; no user action.',
  ),
  entry(
    'wma',
    'WMA / WMA Pro',
    ['wmav1', 'wmav2', 'wmapro', 'wmalossless', 'wmavoice'],
    ['WMA1', 'WMA2', 'WMA Pro', 'WMA Lossless', 'WMA Voice'],
    false,
    false,
    'partial',
    'never',
    'WMA/WMA Pro transcode server-side; WMA Lossless/Voice decode where ffmpeg carries them, else the status is stated.',
  ),
  entry(
    'realaudio',
    'RealAudio',
    ['ralf', 'cook', 'sipr', 'atrac3', 'ra_144', 'ra_288'],
    ['RealAudio Lossless', 'Cook', 'Sipro', 'ATRAC3-in-RA', 'RA 14.4/28.8'],
    false,
    false,
    'partial',
    'never',
    'Status: server ffmpeg decodes Cook/Sipro/ATRAC3 RealAudio where built in; failures state the codec, never a blank panel.',
  ),
  entry(
    'amr',
    'AMR-NB / AMR-WB',
    ['amrnb', 'amrwb'],
    ['AMR-NB 8 kHz', 'AMR-WB 16 kHz'],
    false,
    false,
    'playable',
    'sometimes',
    'AMR narrow/wideband direct where the client probes it, otherwise server transcode (upsampled cleanly).',
  ),
  entry(
    'gsm',
    'GSM',
    ['gsm', 'gsm_ms'],
    ['GSM 06.10', 'GSM Microsoft'],
    false,
    false,
    'playable',
    'never',
    'GSM telephony audio transcodes server-side.',
  ),
  entry(
    'speex',
    'Speex',
    ['speex'],
    ['Speex narrow/wide/ultra-wideband'],
    false,
    false,
    'playable',
    'never',
    'Speex voice audio transcodes server-side.',
  ),
];

export interface AudioCodecsCatalogue {
  total: number;
  playable: number;
  partial: number;
  statusOnly: number;
  clientCommon: number;
  lossless: number;
  codecs: AudioCodecEntry[];
}

export interface AudioCodecClassification {
  codec: AudioCodecEntry | null;
  matchedBy: 'probe' | 'none';
  bitDepth: number | null;
  float: boolean;
  /** HE-AAC SBR/PS profile detected from the ffprobe profile string. */
  heAac: 'v1' | 'v2' | null;
  note: string;
}

export interface ChannelLayoutPlan {
  channels: number;
  /** Human label: mono, stereo, 5.1, 7.1, … */
  label: string;
  layout: string;
  outputChannels: number;
  downmix: boolean;
  /** ITU-R BS.775-style stereo downmix coefficients, when downmixing. */
  coefficients: string | null;
  note: string;
}

export const LAYOUT_BY_CHANNELS: Record<number, { label: string; layout: string }> = {
  1: { label: 'mono', layout: 'mono' },
  2: { label: 'stereo', layout: 'stereo' },
  3: { label: '2.1', layout: '2.1' },
  4: { label: '4.0', layout: '4.0' },
  5: { label: '5.0', layout: '5.0' },
  6: { label: '5.1', layout: '5.1' },
  7: { label: '6.1', layout: '6.1' },
  8: { label: '7.1', layout: '7.1' },
};

export interface AudioTrackFacts {
  index: number;
  codec?: string | null | undefined;
  language?: string | null | undefined;
  title?: string | null | undefined;
  channels?: number | null | undefined;
  isDefault?: boolean | undefined;
  isForced?: boolean | undefined;
}

export interface AudioTrackSelection {
  /** Chosen stream index, or null for disabled / no tracks. */
  index: number | null;
  disabled: boolean;
  reason: string;
  labels: string[];
}

export interface ExternalAudioPlan {
  delayMs: number;
  clamped: boolean;
  /** ffmpeg audio filter for the delay, null at zero. */
  filter: string | null;
  note: string;
}

export interface ReplayGainPlan {
  mode: 'off' | 'track' | 'album';
  appliedDb: number;
  peakCapped: boolean;
  note: string;
}

export type AudioCodecAction = 'direct' | 'transcode' | 'status' | 'probe' | 'disabled';

export interface AudioCodecPlan {
  action: AudioCodecAction;
  label: string;
  status: AudioCodecStatus | 'unknown';
  transcodeTarget: string | null;
  reasons: string[];
  warnings: string[];
  layout: ChannelLayoutPlan;
  passthrough: string;
}
