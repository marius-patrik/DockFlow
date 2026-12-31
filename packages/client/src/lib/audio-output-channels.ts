import { normalizeAudioEffects } from './normalize-audio-effects';
import type { AudioEffectsState } from './video-audio';

/** Output channel count the chain produces (mono spatial = 1). */
export function audioOutputChannels(state: AudioEffectsState): number {
  const s = normalizeAudioEffects(state);
  return !s.bypassAll && s.spatialMode === 'mono' ? 1 : 2;
}
