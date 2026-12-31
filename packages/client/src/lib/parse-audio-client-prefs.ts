import {
  type AudioClientPrefs,
  DEFAULT_AUDIO_CLIENT_PREFS,
  VISUALISATION_MODES,
} from './video-audio';
import { clamp } from './video-audio-clamp';
import { oneOf } from './video-audio-one-of';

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
