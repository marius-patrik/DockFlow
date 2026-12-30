import { clamp01 } from './gradients-clamp01';
import { rgbaToHex } from './gradients-rgba-to-hex';
import type { GradientPaint, Swatch } from './model';
import { sampleGradientStops } from './sample-gradient-stops';

// --- Stop operations -------------------------------------------------------
export function addGradientStop(
  paint: GradientPaint,
  offset: number,
  swatches: Swatch[] = [],
): GradientPaint {
  const at = clamp01(offset);
  const sampled = sampleGradientStops(paint.stops, at, swatches);
  const stops = [...paint.stops, { offset: at, color: rgbaToHex(sampled), opacity: sampled.a }]
    .sort((a, b) => a.offset - b.offset)
    .slice(0, 64);
  return { ...paint, stops };
}
