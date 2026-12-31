/**
 * Video slice 12 (parity §10 audio output & effects): the server owns
 * the audio filter chain (ADR-0017) — loudness normalisation, 10-band
 * EQ + preamp, compressor/night mode, spatial (widen/mono/reverse/
 * crossfeed/binaural), rubberband pitch shift, karaoke centre cut,
 * dialogue enhancement, ReplayGain and resampling are one ordered,
 * bypassable ffmpeg -af chain applied by reopening the session (the
 * slice 9/11 pattern). Output-device selection (setSinkId),
 * visualisation (WebAudio analyser), gapless preload and crossfade
 * fades are playback-surface concerns and live client-side.
 */

export const EQ_BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rock: [4, 3, 2, 0, -1, 0, 2, 3, 4, 4],
  pop: [-1, 2, 3, 3, 1, -1, -1, -1, 1, 2],
  classical: [4, 3, 2, 1, 0, 0, 0, 1, 2, 3],
  jazz: [3, 2, 1, 2, 1, 1, 0, 1, 2, 3],
  dance: [5, 4, 2, 0, 0, 1, 2, 3, 4, 3],
  vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  treble: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  loudness: [5, 4, 2, 0, -2, 0, 2, 4, 5, 5],
  headphone: [3, 2, 1, 0, 1, 2, 2, 1, 2, 3],
} as const;
export type EqPreset = keyof typeof EQ_PRESETS | 'custom';
export const EQ_PRESET_NAMES = [...Object.keys(EQ_PRESETS), 'custom'] as EqPreset[];
export interface CompressorSettings {
  thresholdDb: number;
  ratio: number;
  attackMs: number;
  releaseMs: number;
  makeupDb: number;
}
export const COMPRESSOR_PRESETS: Record<string, CompressorSettings> = {
  gentle: { thresholdDb: -18, ratio: 2, attackMs: 20, releaseMs: 250, makeupDb: 2 },
  night: { thresholdDb: -26, ratio: 8, attackMs: 5, releaseMs: 500, makeupDb: 6 },
  strong: { thresholdDb: -20, ratio: 6, attackMs: 10, releaseMs: 200, makeupDb: 4 },
  broadcast: { thresholdDb: -18, ratio: 4, attackMs: 10, releaseMs: 300, makeupDb: 3 },
};
export type CompressorPreset = keyof typeof COMPRESSOR_PRESETS | 'custom';
export const COMPRESSOR_PRESET_NAMES = [
  ...Object.keys(COMPRESSOR_PRESETS),
  'custom',
] as CompressorPreset[];
export const SPATIAL_MODES = ['off', 'widen', 'mono', 'reverse', 'crossfeed', 'binaural'] as const;
export type SpatialMode = (typeof SPATIAL_MODES)[number];
export const CROSSFEED_PROFILES = ['cmoy', 'jmeier', 'default'] as const;
export type CrossfeedProfile = (typeof CROSSFEED_PROFILES)[number];
export const REPLAYGAIN_MODES = ['off', 'track', 'album'] as const;
export type ReplayGainMode = (typeof REPLAYGAIN_MODES)[number];
export const RESAMPLE_RATES = [0, 22050, 32000, 44100, 48000, 96000] as const;
export const RESAMPLE_QUALITIES = ['standard', 'high'] as const;
export type ResampleQuality = (typeof RESAMPLE_QUALITIES)[number];
export const NORMALIZE_TARGETS = [
  { id: 'broadcast', label: 'Broadcast −23 LUFS (EBU R128)', lufs: -23 },
  { id: 'podcast', label: 'Podcast −16 LUFS', lufs: -16 },
  { id: 'streaming', label: 'Streaming −14 LUFS', lufs: -14 },
  { id: 'loud', label: 'Loud −11 LUFS', lufs: -11 },
] as const;
export const AUDIO_STAGES = [
  'normalize',
  'replaygain',
  'eq',
  'compressor',
  'dialogue',
  'spatial',
  'matrix',
  'karaoke',
  'pitch',
] as const;
export type AudioStageId = (typeof AUDIO_STAGES)[number];
export const AUDIO_STAGE_LABELS: Record<AudioStageId, string> = {
  normalize: 'Loudness normalisation',
  replaygain: 'ReplayGain',
  eq: 'Equalizer + preamp',
  compressor: 'Compressor',
  dialogue: 'Dialogue enhancement',
  spatial: 'Spatial / channels',
  matrix: 'Channel remapping matrix',
  karaoke: 'Karaoke vocal removal',
  pitch: 'Pitch shift',
};
export interface AudioEffectsState {
  bypassAll: boolean;
  order: AudioStageId[];
  normalizeEnabled: boolean;
  normalizeTargetLufs: number;
  eqEnabled: boolean;
  eqPreset: EqPreset;
  eqBands: number[];
  preampDb: number;
  compressorEnabled: boolean;
  compressorPreset: CompressorPreset;
  compThresholdDb: number;
  compRatio: number;
  compAttackMs: number;
  compReleaseMs: number;
  compMakeupDb: number;
  spatialMode: SpatialMode;
  stereoWidth: number;
  crossfeedProfile: CrossfeedProfile;
  pitchSemitones: number;
  karaokeEnabled: boolean;
  karaokeStrength: number;
  dialogueEnabled: boolean;
  replayGainMode: ReplayGainMode;
  replayGainPreventClipping: boolean;
  resampleRate: number;
  resampleQuality: ResampleQuality;
  /** §34 channel remapping: 2 outputs × 8 inputs, row-major. */
  channelMatrixEnabled: boolean;
  channelMatrix: number[];
}
export const DEFAULT_AUDIO_EFFECTS: AudioEffectsState = {
  bypassAll: false,
  order: [...AUDIO_STAGES],
  normalizeEnabled: false,
  normalizeTargetLufs: -14,
  eqEnabled: false,
  eqPreset: 'flat',
  eqBands: [...EQ_PRESETS.flat],
  preampDb: 0,
  compressorEnabled: false,
  compressorPreset: 'night',
  compThresholdDb: -26,
  compRatio: 8,
  compAttackMs: 5,
  compReleaseMs: 500,
  compMakeupDb: 6,
  spatialMode: 'off',
  stereoWidth: 1.5,
  crossfeedProfile: 'cmoy',
  pitchSemitones: 0,
  karaokeEnabled: false,
  karaokeStrength: 0.9,
  dialogueEnabled: false,
  replayGainMode: 'off',
  replayGainPreventClipping: true,
  resampleRate: 0,
  resampleQuality: 'standard',
  channelMatrixEnabled: false,
  channelMatrix: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
};
// ------------------------------------------------------- ReplayGain --

export interface ReplayGainTags {
  trackGainDb: number | null;
  trackPeak: number | null;
  albumGainDb: number | null;
  albumPeak: number | null;
}
/** ReplayGain reference level (RG 2.0): −18 LUFS. */
export const REPLAYGAIN_REFERENCE_LUFS = -18;
// ------------------------------------------- persistence (scope) -----

export type AudioScope = 'global' | 'per-file';
export interface AudioPrefs {
  scope: AudioScope;
  global: AudioEffectsState;
  perFile: Record<string, AudioEffectsState>;
}
export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  scope: 'global',
  global: DEFAULT_AUDIO_EFFECTS,
  perFile: {},
};
// ------------------------------------- client prefs + visualisation --

export const VISUALISATION_MODES = ['off', 'spectrum', 'scope', 'vu', 'cover'] as const;
export type VisualisationMode = (typeof VISUALISATION_MODES)[number];
export interface AudioClientPrefs {
  /** Fade out/in seconds between queue items (0 = off). */
  crossfadeSec: number;
  /** Warm the next queue item's server session before it ends. */
  gaplessPreload: boolean;
  visualisation: VisualisationMode;
  outputDeviceId: string;
}
export const DEFAULT_AUDIO_CLIENT_PREFS: AudioClientPrefs = {
  crossfadeSec: 0,
  gaplessPreload: true,
  visualisation: 'off',
  outputDeviceId: '',
};
