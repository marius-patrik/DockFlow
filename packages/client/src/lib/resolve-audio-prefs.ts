import type { AudioEffectsState, AudioPrefs } from './video-audio';

export function resolveAudioPrefs(prefs: AudioPrefs, path: string): AudioEffectsState {
  if (prefs.scope === 'per-file' && prefs.perFile[path]) return prefs.perFile[path];
  return prefs.global;
}
