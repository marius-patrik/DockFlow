import { clampRate } from './clamp-rate';
import { RATE_PRESETS } from './video-playback';

/** Next preset above/below the current rate (wraps at the ends). */
export function presetRate(rate: number, direction: 1 | -1): number {
  const current = clampRate(rate);
  if (direction > 0) {
    return RATE_PRESETS.find((preset) => preset > current + 1e-9) ?? RATE_PRESETS[0];
  }
  return (
    [...RATE_PRESETS].reverse().find((preset) => preset < current - 1e-9) ??
    RATE_PRESETS[RATE_PRESETS.length - 1] ??
    0
  );
}
