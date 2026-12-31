import { DEFAULT_JUMPS, type JumpConfig } from './video-playback';

export function normalizeJumps(input: Partial<JumpConfig> | null | undefined): JumpConfig {
  const clamp = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(3600, Math.max(1, Math.round(value)))
      : fallback;
  return {
    shortSec: clamp(input?.shortSec, DEFAULT_JUMPS.shortSec),
    mediumSec: clamp(input?.mediumSec, DEFAULT_JUMPS.mediumSec),
    longSec: clamp(input?.longSec, DEFAULT_JUMPS.longSec),
  };
}
