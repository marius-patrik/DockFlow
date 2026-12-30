import type { VideoAdjustmentsLike } from './video-effects';
import { clamp } from './video-effects-clamp';
import { round } from './video-effects-round';

/**
 * Instant CSS preview of the adjustment sliders (the server eq/hue
 * chain remains exact on reopen). Gamma has no CSS equivalent and
 * is approximated with a brightness curve factor, stated in UI.
 */
export function liveAdjustmentCssFilter(
  adjustments: Partial<VideoAdjustmentsLike> | null | undefined,
): string | undefined {
  const brightness = clamp(adjustments?.brightness, -1, 1, 0);
  const contrast = clamp(adjustments?.contrast, 0, 3, 1);
  const saturation = clamp(adjustments?.saturation, 0, 3, 1);
  const gamma = clamp(adjustments?.gamma, 0.1, 10, 1);
  const hue = clamp(adjustments?.hue, -180, 180, 0);
  const parts: string[] = [];
  const cssBrightness = (1 + brightness) * gamma ** -0.25;
  if (Math.abs(cssBrightness - 1) > 0.001) parts.push(`brightness(${round(cssBrightness)})`);
  if (Math.abs(contrast - 1) > 0.001) parts.push(`contrast(${round(contrast)})`);
  if (Math.abs(saturation - 1) > 0.001) parts.push(`saturate(${round(saturation)})`);
  if (Math.abs(hue) > 0.5) parts.push(`hue-rotate(${round(hue)}deg)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}
