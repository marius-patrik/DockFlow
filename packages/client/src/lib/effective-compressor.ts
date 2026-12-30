import { type AudioEffectsState, COMPRESSOR_PRESETS, type CompressorSettings } from './video-audio';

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
