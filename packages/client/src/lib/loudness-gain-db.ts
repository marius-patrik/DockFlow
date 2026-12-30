import { LOUDNESS_TARGETS, type Loudness, type LoudnessTarget } from './video-more';

export function loudnessGainDb(loudness: Loudness, target: LoudnessTarget): number {
  const wanted = LOUDNESS_TARGETS[target] - loudness.integratedLufs;
  // Never push true peak over -1 dBTP.
  const headroom = -1 - loudness.truePeakDbtp;
  return Math.round(Math.min(wanted, headroom) * 10) / 10;
}
