import { parseReplayGain } from './parse-replay-gain';
import type { ReplayGainMode } from './video-audio';

/** Gain to apply for a mode; album falls back to track. Null = no tag. */
export function replayGainDbFor(
  tags: Record<string, string>,
  mode: ReplayGainMode,
  preventClipping: boolean,
): number | null {
  if (mode === 'off') return null;
  const parsed = parseReplayGain(tags);
  const gainDb = mode === 'album' ? (parsed.albumGainDb ?? parsed.trackGainDb) : parsed.trackGainDb;
  if (gainDb === null) return null;
  const peak = mode === 'album' ? (parsed.albumPeak ?? parsed.trackPeak) : parsed.trackPeak;
  if (preventClipping && peak !== null && peak > 0) {
    const maxGain = -20 * Math.log10(peak);
    return Math.round(Math.min(gainDb, maxGain) * 100) / 100;
  }
  return gainDb;
}
