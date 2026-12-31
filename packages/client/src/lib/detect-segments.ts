import type { SegmentResult, SilenceSegment } from './music-analysis';
import { round2 } from './music-analysis-round2';

export function detectSegments(samples: Float32Array, sampleRate: number): SegmentResult {
  const windowSec = 0.25;
  const window = Math.max(1, Math.round(sampleRate * windowSec));
  const windows = Math.floor(samples.length / window);
  const levels: number[] = [];
  for (let w = 0; w < windows; w++) {
    let sum = 0;
    for (let i = w * window; i < (w + 1) * window; i++) sum += (samples[i] ?? 0) ** 2;
    levels.push(Math.sqrt(sum / window));
  }
  const peak = Math.max(...levels, 0);
  const threshold = peak * 10 ** (-45 / 20);
  const silence: SilenceSegment[] = [];
  let runStart: number | null = null;
  for (let w = 0; w <= windows; w++) {
    const quiet = w < windows && (levels[w] ?? 0) <= threshold;
    if (quiet && runStart === null) runStart = w;
    if (!quiet && runStart !== null) {
      if ((w - runStart) * windowSec >= 0.5)
        silence.push({ startSec: round2(runStart * windowSec), endSec: round2(w * windowSec) });
      runStart = null;
    }
  }
  const durationSec = samples.length / sampleRate;
  const intro = silence.find((segment) => segment.startSec === 0);
  const outro = silence.find((segment) => segment.endSec >= durationSec - windowSec);
  // Section markers: sustained level shift between neighbouring 4 s means.
  const markers: number[] = [];
  const span = Math.round(4 / windowSec);
  for (let w = span; w + span <= windows; w++) {
    const before = levels.slice(w - span, w).reduce((a, b) => a + b, 0) / span;
    const after = levels.slice(w, w + span).reduce((a, b) => a + b, 0) / span;
    if (
      before > threshold &&
      after > threshold &&
      Math.abs(after - before) / Math.max(before, after) > 0.45
    ) {
      const at = round2(w * windowSec);
      if (markers.length === 0 || at - (markers[markers.length - 1] ?? 0) >= 8) markers.push(at);
    }
  }
  return {
    silence,
    introSilenceSec: intro ? intro.endSec : 0,
    outroSilenceSec: outro ? round2(durationSec - outro.startSec) : 0,
    sectionMarkersSec: markers.slice(0, 32),
  };
}
