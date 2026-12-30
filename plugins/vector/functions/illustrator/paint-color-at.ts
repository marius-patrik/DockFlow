import type { Bounds, Rgba01 } from './appearance';
import { colorToRgba01 } from './color-to-rgba01';
import type { GradientSampleContext } from './gradients';
import type { Paint, Swatch, Vec } from './model';
import { paintBaseColor } from './paint-base-color';
import { patternLocalPoint } from './pattern-local-point';
import { sampleGradientAt } from './sample-gradient-at';
import { samplePatternMotif } from './sample-pattern-motif';

/** Colour of a paint at a document point (gradient/pattern aware). */
export function paintColorAt(
  paint: Paint,
  point: Vec,
  bounds: Bounds,
  swatches: Swatch[],
  opacity = 1,
  context: GradientSampleContext = {},
): Rgba01 {
  if (paint.type === 'none') return { r: 0, g: 0, b: 0, a: 0 };
  if (paint.type === 'solid') {
    const color = paintBaseColor(paint, swatches) ?? '#000000';
    return colorToRgba01(color, opacity);
  }
  if (paint.type === 'gradient') {
    const sampled = sampleGradientAt(paint, point, bounds, swatches, context);
    return { ...sampled, a: sampled.a * opacity };
  }
  // Pattern: tile-type aware local point, then motif test.
  const { u, v } = patternLocalPoint(paint, point);
  const foreground = samplePatternMotif(paint, u, v);
  if (foreground) return colorToRgba01(paint.foreground, opacity);
  return paint.background ? colorToRgba01(paint.background, opacity) : { r: 0, g: 0, b: 0, a: 0 };
}
