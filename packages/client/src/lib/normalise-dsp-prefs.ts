import type { PlaybackDspPrefs } from './music-playback-engine';
import { clamp } from './music-playback-engine-clamp';
import { type PartialUndefined } from '@dockflow/lib/omit-undefined';

export function normaliseDspPrefs(
  raw: PartialUndefined<PlaybackDspPrefs> | null | undefined,
): PlaybackDspPrefs {
  const input = raw ?? {};
  return {
    replayGainMode:
      input.replayGainMode === 'off' || input.replayGainMode === 'album'
        ? input.replayGainMode
        : 'track',
    preampDb: clamp(input.preampDb ?? 0, -12, 12, 0),
    bassDb: clamp(input.bassDb ?? 0, -12, 12, 0),
    trebleDb: clamp(input.trebleDb ?? 0, -12, 12, 0),
    balance: clamp(input.balance ?? 0, -1, 1, 0),
    mono: input.mono === true,
    nightMode: input.nightMode === true,
    introSkipSec: clamp(input.introSkipSec ?? 0, 0, 120, 0),
  };
}
