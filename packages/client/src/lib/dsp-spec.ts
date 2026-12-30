import type { DspSpec, PlaybackDspPrefs } from './music-playback-engine';
import { normaliseDspPrefs } from './normalise-dsp-prefs';

export function dspSpec(prefs: PlaybackDspPrefs): DspSpec {
  const p = normaliseDspPrefs(prefs);
  return {
    bass: { type: 'lowshelf', frequency: 200, gainDb: p.bassDb },
    treble: { type: 'highshelf', frequency: 4000, gainDb: p.trebleDb },
    pan: p.mono ? 0 : p.balance,
    mono: p.mono,
    compressor: p.nightMode
      ? { enabled: true, thresholdDb: -28, ratio: 6, attackSec: 0.01, releaseSec: 0.3, kneeDb: 18 }
      : { enabled: false, thresholdDb: 0, ratio: 1, attackSec: 0.003, releaseSec: 0.25, kneeDb: 0 },
  };
}
