import { normalizeAudioEffects } from './normalize-audio-effects';
import type { AudioEffectsState, AudioPrefs } from './video-audio';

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
