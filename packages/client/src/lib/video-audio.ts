import { dialogueEnhanceFilter } from './video-more';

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

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Effective EQ bands: a named preset wins over stored custom bands. */
export function effectiveEqBands(state: AudioEffectsState): number[] {
  if (state.eqPreset !== 'custom') return [...EQ_PRESETS[state.eqPreset]];
  return EQ_BAND_FREQUENCIES.map((_, i) => clamp(state.eqBands[i], -20, 20, 0));
}

/** Effective compressor settings: a named preset wins over custom fields. */
export function effectiveCompressor(state: AudioEffectsState): CompressorSettings {
  if (state.compressorPreset !== 'custom')
    return { ...COMPRESSOR_PRESETS[state.compressorPreset]! };
  return {
    thresholdDb: state.compThresholdDb,
    ratio: state.compRatio,
    attackMs: state.compAttackMs,
    releaseMs: state.compReleaseMs,
    makeupDb: state.compMakeupDb,
  };
}

export function normalizeAudioEffects(
  value?: Partial<AudioEffectsState> | null,
): AudioEffectsState {
  const v = value ?? {};
  const seen = new Set<string>();
  const order: AudioStageId[] = [];
  for (const stage of Array.isArray(v.order) ? v.order : []) {
    if ((AUDIO_STAGES as readonly string[]).includes(stage) && !seen.has(stage)) {
      seen.add(stage);
      order.push(stage as AudioStageId);
    }
  }
  for (const stage of AUDIO_STAGES) if (!seen.has(stage)) order.push(stage);
  return {
    bypassAll: v.bypassAll === true,
    order,
    normalizeEnabled: v.normalizeEnabled === true,
    normalizeTargetLufs: clamp(v.normalizeTargetLufs, -36, -5, -14),
    eqEnabled: v.eqEnabled === true,
    eqPreset: oneOf(v.eqPreset, EQ_PRESET_NAMES, 'flat'),
    eqBands: EQ_BAND_FREQUENCIES.map((_, i) =>
      clamp(Array.isArray(v.eqBands) ? v.eqBands[i] : 0, -20, 20, 0),
    ),
    preampDb: clamp(v.preampDb, -20, 20, 0),
    compressorEnabled: v.compressorEnabled === true,
    compressorPreset: oneOf(v.compressorPreset, COMPRESSOR_PRESET_NAMES, 'night'),
    compThresholdDb: clamp(v.compThresholdDb, -60, 0, -26),
    compRatio: clamp(v.compRatio, 1, 20, 8),
    compAttackMs: clamp(v.compAttackMs, 0.01, 2000, 5),
    compReleaseMs: clamp(v.compReleaseMs, 1, 9000, 500),
    compMakeupDb: clamp(v.compMakeupDb, 0, 24, 6),
    spatialMode: oneOf(v.spatialMode, SPATIAL_MODES, 'off'),
    stereoWidth: clamp(v.stereoWidth, 0, 2.5, 1.5),
    crossfeedProfile: oneOf(v.crossfeedProfile, CROSSFEED_PROFILES, 'cmoy'),
    pitchSemitones: clamp(v.pitchSemitones, -12, 12, 0),
    karaokeEnabled: v.karaokeEnabled === true,
    karaokeStrength: clamp(v.karaokeStrength, 0, 1, 0.9),
    dialogueEnabled: v.dialogueEnabled === true,
    replayGainMode: oneOf(v.replayGainMode, REPLAYGAIN_MODES, 'off'),
    replayGainPreventClipping: v.replayGainPreventClipping !== false,
    resampleRate: (RESAMPLE_RATES as readonly number[]).includes(Number(v.resampleRate))
      ? Number(v.resampleRate)
      : 0,
    resampleQuality: oneOf(v.resampleQuality, RESAMPLE_QUALITIES, 'standard'),
    channelMatrixEnabled: v.channelMatrixEnabled === true,
    channelMatrix: Array.from({ length: 16 }, (_, i) =>
      clamp(
        Array.isArray(v.channelMatrix) ? v.channelMatrix[i] : undefined,
        -2,
        2,
        i === 0 || i === 9 ? 1 : 0,
      ),
    ),
  };
}

/** True when the chain would not change a single sample. */
export function isDefaultAudioEffects(state: AudioEffectsState): boolean {
  const s = normalizeAudioEffects(state);
  if (s.bypassAll) return true;
  return (
    !s.normalizeEnabled &&
    !s.eqEnabled &&
    s.preampDb === 0 &&
    !s.compressorEnabled &&
    s.spatialMode === 'off' &&
    s.pitchSemitones === 0 &&
    !s.karaokeEnabled &&
    !s.dialogueEnabled &&
    s.replayGainMode === 'off' &&
    !s.channelMatrixEnabled &&
    s.resampleRate === 0
  );
}

const num = (value: number, digits = 3): string =>
  String(Math.round(value * 10 ** digits) / 10 ** digits);

/**
 * The ordered ffmpeg -af chain for a state, or null when bypassed /
 * default. `replayGainDb` is resolved server-side from the file's
 * tags (null = no tag, stage skipped). Resampling always runs last.
 */
export function audioFilterChain(
  state: AudioEffectsState,
  context: { channels: number | null; replayGainDb: number | null },
): string | null {
  const s = normalizeAudioEffects(state);
  if (s.bypassAll) return null;
  const stages: Record<AudioStageId, string | null> = {
    normalize: s.normalizeEnabled
      ? `loudnorm=I=${num(s.normalizeTargetLufs, 1)}:TP=-1:LRA=11,aresample=48000`
      : null,
    replaygain:
      s.replayGainMode !== 'off' && context.replayGainDb !== null && context.replayGainDb !== 0
        ? `volume=${num(context.replayGainDb, 2)}dB`
        : null,
    eq:
      s.eqEnabled || s.preampDb !== 0
        ? [
            ...(s.preampDb !== 0 ? [`volume=${num(s.preampDb, 1)}dB`] : []),
            ...(s.eqEnabled
              ? effectiveEqBands(s)
                  .map((gain, i) =>
                    gain !== 0
                      ? `equalizer=f=${EQ_BAND_FREQUENCIES[i]}:width_type=o:width=1:g=${num(gain, 1)}`
                      : null,
                  )
                  .filter((f): f is string => f !== null)
              : []),
          ].join(',') || null
        : null,
    compressor: s.compressorEnabled
      ? (() => {
          const c = effectiveCompressor(s);
          return (
            `acompressor=threshold=${num(c.thresholdDb, 1)}dB:ratio=${num(c.ratio, 1)}` +
            `:attack=${num(c.attackMs, 1)}:release=${num(c.releaseMs, 0)}` +
            (c.makeupDb !== 0 ? `,volume=${num(c.makeupDb, 1)}dB` : '')
          );
        })()
      : null,
    dialogue: s.dialogueEnabled ? dialogueEnhanceFilter(context.channels) : null,
    spatial:
      s.spatialMode === 'off'
        ? null
        : s.spatialMode === 'mono'
          ? 'aformat=channel_layouts=mono'
          : s.spatialMode === 'reverse'
            ? 'aformat=channel_layouts=stereo,pan=stereo|c0=c1|c1=c0'
            : s.spatialMode === 'widen'
              ? (() => {
                  const a = (1 + s.stereoWidth) / 2;
                  const b = (1 - s.stereoWidth) / 2;
                  return `aformat=channel_layouts=stereo,pan=stereo|c0=${num(a)}*c0+${num(b)}*c1|c1=${num(b)}*c0+${num(a)}*c1`;
                })()
              : s.spatialMode === 'crossfeed'
                ? `aformat=channel_layouts=stereo,bs2b=profile=${s.crossfeedProfile}`
                : // binaural: Meier crossfeed + a whisper of room echo
                  'aformat=channel_layouts=stereo,bs2b=profile=jmeier,aecho=0.8:0.7:40:0.18',
    matrix: s.channelMatrixEnabled ? channelMatrixFilter(s.channelMatrix) : null,
    karaoke: s.karaokeEnabled
      ? `aformat=channel_layouts=stereo,pan=stereo|c0=c0-${num(s.karaokeStrength, 2)}*c1|c1=c1-${num(s.karaokeStrength, 2)}*c0`
      : null,
    pitch:
      s.pitchSemitones !== 0
        ? `rubberband=pitch=${num(2 ** (s.pitchSemitones / 12), 6)}:formant=preserved`
        : null,
  };
  const chain = s.order.map((stage) => stages[stage]).filter((f): f is string => Boolean(f));
  if (s.resampleRate > 0) {
    chain.push(
      s.resampleQuality === 'high'
        ? `aresample=${s.resampleRate}:precision=28:dither_method=triangular_hp:cutoff=0.97`
        : `aresample=${s.resampleRate}`,
    );
  }
  return chain.length > 0 ? chain.join(',') : null;
}

/** §34 channel remapping matrix (2 out × 8 in) as a pan filter. */
export function channelMatrixFilter(matrix: number[]): string {
  const cell = (row: number, col: number) => clamp(matrix[row * 8 + col], -2, 2, 0);
  const expr = (row: number) => {
    const terms = Array.from({ length: 8 }, (_, col) => ({ col, gain: cell(row, col) }))
      .filter(({ gain }) => gain !== 0)
      .map(({ col, gain }) => `${num(gain, 3)}*c${col}`);
    return terms.length > 0 ? terms.join('+').replace(/\+-/g, '-') : '0*c0';
  };
  return `pan=stereo|c0=${expr(0)}|c1=${expr(1)}`;
}

/** Output channel count the chain produces (mono spatial = 1). */
export function audioOutputChannels(state: AudioEffectsState): number {
  const s = normalizeAudioEffects(state);
  return !s.bypassAll && s.spatialMode === 'mono' ? 1 : 2;
}

// ------------------------------------------------------- ReplayGain --

export interface ReplayGainTags {
  trackGainDb: number | null;
  trackPeak: number | null;
  albumGainDb: number | null;
  albumPeak: number | null;
}

/** Parse REPLAYGAIN_* tags (any case, "−6.50 dB" / bare numbers). */
export function parseReplayGain(tags: Record<string, string>): ReplayGainTags {
  const lower = new Map(Object.entries(tags).map(([k, v]) => [k.toLowerCase(), v]));
  const gain = (key: string): number | null => {
    const raw = lower.get(key);
    if (!raw) return null;
    const parsed = Number.parseFloat(raw.replace(/db/i, '').trim());
    return Number.isFinite(parsed) ? parsed : null;
  };
  const peak = (key: string): number | null => {
    const raw = lower.get(key);
    if (!raw) return null;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };
  return {
    trackGainDb: gain('replaygain_track_gain'),
    trackPeak: peak('replaygain_track_peak'),
    albumGainDb: gain('replaygain_album_gain'),
    albumPeak: peak('replaygain_album_peak'),
  };
}

/** Gain to apply for a mode; album falls back to track. Null = no tag. */
export function replayGainDbFor(
  tags: Record<string, string>,
  mode: ReplayGainMode,
  preventClipping: boolean,
): number | null {
  if (mode === 'off') return null;
  const parsed = parseReplayGain(tags);
  const gainDb = mode === 'album' ? (parsed.albumGainDb ?? parsed.trackGainDb) : parsed.trackGainDb;
  if (gainDb === null) return null;
  const peak = mode === 'album' ? (parsed.albumPeak ?? parsed.trackPeak) : parsed.trackPeak;
  if (preventClipping && peak !== null && peak > 0) {
    const maxGain = -20 * Math.log10(peak);
    return Math.round(Math.min(gainDb, maxGain) * 100) / 100;
  }
  return gainDb;
}

/** ReplayGain reference level (RG 2.0): −18 LUFS. */
export const REPLAYGAIN_REFERENCE_LUFS = -18;

/** Tags for a measured loudness (EBU R128 scan result). */
export function replayGainTagsFor(
  integratedLufs: number,
  truePeakDbtp: number,
): Record<string, string> {
  const gainDb = REPLAYGAIN_REFERENCE_LUFS - integratedLufs;
  const peak = 10 ** (truePeakDbtp / 20);
  return {
    REPLAYGAIN_TRACK_GAIN: `${gainDb >= 0 ? '+' : ''}${gainDb.toFixed(2)} dB`,
    REPLAYGAIN_TRACK_PEAK: peak.toFixed(6),
    REPLAYGAIN_REFERENCE_LOUDNESS: '89.0 dB',
  };
}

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

export function parseAudioPrefs(raw: string | null): AudioPrefs {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<AudioPrefs> | null;
    if (!parsed) return DEFAULT_AUDIO_PREFS;
    const perFile: Record<string, AudioEffectsState> = {};
    for (const [key, value] of Object.entries(parsed.perFile ?? {}))
      perFile[key] = normalizeAudioEffects(value);
    return {
      scope: parsed.scope === 'per-file' ? 'per-file' : 'global',
      global: normalizeAudioEffects(parsed.global),
      perFile,
    };
  } catch {
    return DEFAULT_AUDIO_PREFS;
  }
}

export function resolveAudioPrefs(prefs: AudioPrefs, path: string): AudioEffectsState {
  if (prefs.scope === 'per-file' && prefs.perFile[path]) return prefs.perFile[path];
  return prefs.global;
}

export function storeAudioPrefs(
  prefs: AudioPrefs,
  path: string,
  value: AudioEffectsState,
): AudioPrefs {
  const normalized = normalizeAudioEffects(value);
  if (prefs.scope === 'per-file' && path)
    return { ...prefs, perFile: { ...prefs.perFile, [path]: normalized } };
  return { ...prefs, global: normalized };
}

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

export function parseAudioClientPrefs(raw: string | null): AudioClientPrefs {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<AudioClientPrefs> | null;
    if (!parsed) return DEFAULT_AUDIO_CLIENT_PREFS;
    return {
      crossfadeSec: clamp(parsed.crossfadeSec, 0, 12, 0),
      gaplessPreload: parsed.gaplessPreload !== false,
      visualisation: oneOf(parsed.visualisation, VISUALISATION_MODES, 'off'),
      outputDeviceId: typeof parsed.outputDeviceId === 'string' ? parsed.outputDeviceId : '',
    };
  } catch {
    return DEFAULT_AUDIO_CLIENT_PREFS;
  }
}

/** Equal-power fade factors for queue crossfade (out then in). */
export function fadeOutFactor(remainingSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || remainingSec >= crossfadeSec) return 1;
  if (remainingSec <= 0) return 0;
  return Math.sqrt(remainingSec / crossfadeSec);
}
export function fadeInFactor(elapsedSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || elapsedSec >= crossfadeSec) return 1;
  if (elapsedSec <= 0) return 0;
  return Math.sqrt(elapsedSec / crossfadeSec);
}

/** Log-spaced spectrum bars (0–1) from AnalyserNode byte frequency data. */
export function spectrumBars(frequencyData: Uint8Array, barCount: number): number[] {
  if (frequencyData.length === 0 || barCount <= 0) return [];
  const bars: number[] = [];
  for (let bar = 0; bar < barCount; bar++) {
    const start = Math.floor(frequencyData.length ** (bar / barCount)) - 1;
    const end = Math.max(start + 1, Math.floor(frequencyData.length ** ((bar + 1) / barCount)) - 1);
    let peak = 0;
    for (let i = Math.max(0, start); i < Math.min(frequencyData.length, end); i++)
      peak = Math.max(peak, frequencyData[i] ?? 0);
    bars.push(peak / 255);
  }
  return bars;
}

/** Peak + RMS level in dBFS from AnalyserNode byte time-domain data. */
export function vuLevel(timeData: Uint8Array): { peakDb: number; rmsDb: number } {
  if (timeData.length === 0) return { peakDb: -60, rmsDb: -60 };
  let peak = 0;
  let sumSquares = 0;
  for (const sample of timeData) {
    const value = Math.abs(sample - 128) / 128;
    peak = Math.max(peak, value);
    sumSquares += value * value;
  }
  const rms = Math.sqrt(sumSquares / timeData.length);
  const toDb = (v: number) => (v <= 0 ? -60 : Math.max(-60, 20 * Math.log10(v)));
  return { peakDb: toDb(peak), rmsDb: toDb(rms) };
}
