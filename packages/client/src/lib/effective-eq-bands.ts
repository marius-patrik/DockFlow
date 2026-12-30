import { type AudioEffectsState, EQ_BAND_FREQUENCIES, EQ_PRESETS } from './video-audio';
import { clamp } from './video-audio-clamp';

/** Effective EQ bands: a named preset wins over stored custom bands. */
export function effectiveEqBands(state: AudioEffectsState): number[] {
  if (state.eqPreset !== 'custom') return [...EQ_PRESETS[state.eqPreset]];
  return EQ_BAND_FREQUENCIES.map((_, i) => clamp(state.eqBands[i], -20, 20, 0));
}
