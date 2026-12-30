import {
  AUDIO_STAGES,
  type AudioEffectsState,
  type AudioStageId,
  COMPRESSOR_PRESET_NAMES,
  CROSSFEED_PROFILES,
  EQ_BAND_FREQUENCIES,
  EQ_PRESET_NAMES,
  REPLAYGAIN_MODES,
  RESAMPLE_QUALITIES,
  RESAMPLE_RATES,
  SPATIAL_MODES,
} from './video-audio';
import { clamp } from './video-audio-clamp';
import { oneOf } from './video-audio-one-of';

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
