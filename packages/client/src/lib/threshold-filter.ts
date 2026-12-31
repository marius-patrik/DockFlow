import { clamp } from './video-effects-clamp';

/** Luma threshold filter; level 0 = off, else 1..254. */
export function thresholdFilter(level: unknown): string | null {
  const value = Math.round(clamp(level, 0, 254, 0));
  if (value <= 0) return null;
  return `lutyuv=y='if(gt(val,${value}),255,0)':u=128:v=128`;
}
