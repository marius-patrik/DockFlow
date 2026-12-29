import type { IconSizeToken } from './icon-size-token';
import { iconTokenForClass } from './icon-token-for-class';

/**
 * Optical icon stroke (UX §14): a stroke specified in 24-unit viewBox
 * coordinates renders thinner as the icon shrinks (2 units at the
 * 14px small token is ~1.2px, at the 20px large token ~1.7px), so
 * small icons look washed out beside large ones at the same nominal
 * width. The three shared size tokens therefore carry an optical
 * factor around the caller's/base width: small icons draw slightly
 * heavier, large icons slightly lighter, base is untouched. The
 * user's `appearance.iconStrokeWidth` remains the base every token
 * derives from, so the setting moves the whole pack together.
 */
const OPTICAL_STROKE_FACTOR: Record<IconSizeToken, number> = {
  sm: 1.15,
  base: 1,
  lg: 0.9,
};

export function opticalIconStrokeWidth(input: {
  strokeWidth: number | string | undefined;
  size?: number | undefined;
  className?: string | undefined;
}): number | undefined {
  const { strokeWidth } = input;
  if (strokeWidth === undefined) return undefined;
  const base =
    typeof strokeWidth === 'number'
      ? strokeWidth
      : strokeWidth.trim() === ''
        ? Number.NaN
        : Number(strokeWidth.trim());
  if (!Number.isFinite(base) || base < 0) return undefined;
  const factor = OPTICAL_STROKE_FACTOR[iconTokenForClass(input.className, input.size)];
  return Math.round(base * factor * 1000) / 1000;
}
