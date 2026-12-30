import {
  DEFAULT_PLAYBACK_PREFS,
  EQ_PRESETS,
  type PlaybackPrefs,
} from '@dockflow/plugin-music/functions/music-playback';
import { clampEqGains } from './clamp-eq-gains';
import { clampSpeed } from './clamp-speed';
import { clampVolume } from './clamp-volume';
import type { OutputVolumes } from './music-playback-engine';
import { normaliseDspPrefs } from './normalise-dsp-prefs';

export function parsePlaybackPrefs(raw: string | null): PlaybackPrefs {
  if (!raw)
    return { ...DEFAULT_PLAYBACK_PREFS, eqGains: [...(EQ_PRESETS.flat ?? [])], outputVolumes: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<PlaybackPrefs>;
    return {
      ...normaliseDspPrefs(parsed),
      volume: clampVolume(typeof parsed.volume === 'number' ? parsed.volume : 1),
      muted: parsed.muted === true,
      speed: clampSpeed(typeof parsed.speed === 'number' ? parsed.speed : 1),
      eqGains: clampEqGains(
        Array.isArray(parsed.eqGains) ? parsed.eqGains : (EQ_PRESETS.flat ?? []),
      ),
      outputVolumes:
        parsed.outputVolumes && typeof parsed.outputVolumes === 'object'
          ? (parsed.outputVolumes as OutputVolumes)
          : {},
    };
  } catch {
    return { ...DEFAULT_PLAYBACK_PREFS, eqGains: [...(EQ_PRESETS.flat ?? [])], outputVolumes: {} };
  }
}
