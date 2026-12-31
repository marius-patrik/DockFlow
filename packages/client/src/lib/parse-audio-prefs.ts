import { normalizeAudioEffects } from './normalize-audio-effects';
import { type AudioEffectsState, type AudioPrefs, DEFAULT_AUDIO_PREFS } from './video-audio';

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
