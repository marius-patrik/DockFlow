import { normalizeAudioEffects } from './normalize-audio-effects';
import type { AudioEffectsState } from './video-audio';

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
