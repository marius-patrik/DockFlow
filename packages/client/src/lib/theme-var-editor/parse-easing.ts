import { EASING_PRESETS } from './easing-presets';
import type { EasingCurve } from './types';

/** Parse `cubic-bezier(…)` or a keyword easing; null for var()/other. */
export function parseEasing(value: string): EasingCurve | null {
  const trimmed = value.trim();
  const preset = EASING_PRESETS.find((entry) => entry.value === trimmed);
  if (preset) return { ...preset.curve };
  const match = trimmed.match(
    /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/,
  );
  if (!match) return null;
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = match.slice(1).map(Number.parseFloat);
  if ([x1, y1, x2, y2].some((entry) => Number.isNaN(entry))) return null;
  return { x1, y1, x2, y2 };
}
