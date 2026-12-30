import type { CadStoryboard } from './render-types';

export function normalizeStoryboard(storyboard: CadStoryboard): CadStoryboard {
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  return {
    ...storyboard,
    durationSec: clamp(storyboard.durationSec, 0.1, 600, 6),
    fps: Math.round(clamp(storyboard.fps, 1, 60, 24)),
    actions: (storyboard.actions ?? []).slice(0, 500).map((action) => ({
      ...action,
      startSec: clamp(action.startSec, 0, 600, 0),
      durationSec: clamp(action.durationSec, 0, 600, 1),
    })),
  };
}
