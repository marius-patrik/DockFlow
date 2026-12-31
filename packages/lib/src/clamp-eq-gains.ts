import { EQ_FREQUENCIES, EQ_GAIN_LIMIT_DB } from '@dockflow/lib/music/music-playback';

export function clampEqGains(gains: readonly number[]): number[] {
  return EQ_FREQUENCIES.map((_, i) => {
    const value = gains[i] ?? 0;
    return Math.max(-EQ_GAIN_LIMIT_DB, Math.min(EQ_GAIN_LIMIT_DB, value));
  });
}
