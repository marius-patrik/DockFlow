import type { OsdState } from './video-playback';

export function osdVisible(osd: OsdState | null, nowMs: number): boolean {
  return osd !== null && nowMs - osd.shownAtMs < osd.durationMs;
}
