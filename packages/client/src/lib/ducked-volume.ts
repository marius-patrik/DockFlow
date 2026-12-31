import { num } from './video-session-num';

/** Ducked volume while agent voice / a notification is active. */
export function duckedVolume(volume: number, duckLevel: number, active: boolean): number {
  const base = num(volume, 1, 0, 2);
  if (!active) return base;
  return Math.round(base * num(duckLevel, 0.25, 0, 1) * 1000) / 1000;
}
