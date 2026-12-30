import { clamp } from './video-effects-clamp';

/** Split-preview geometry: before left, after right, % clamped. */
export function splitPreviewPlan(percent: unknown): {
  percent: number;
  beforeClip: string;
  afterClip: string;
} {
  const clamped = Math.round(clamp(percent, 0, 100, 50));
  return {
    percent: clamped,
    beforeClip: `inset(0 ${100 - clamped}% 0 0)`,
    afterClip: `inset(0 0 0 ${clamped}%)`,
  };
}
