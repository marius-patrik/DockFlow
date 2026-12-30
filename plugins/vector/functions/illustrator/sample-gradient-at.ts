import type { GradientBounds, GradientSampleContext, Rgba01 } from './gradients';
import { clamp01 } from './gradients-clamp01';
import type { GradientPaint, Swatch, Vec } from './model';
import { sampleFreeform } from './sample-freeform';
import { sampleGradientStops } from './sample-gradient-stops';
import { sampleMesh } from './sample-mesh';

export function sampleGradientAt(
  paint: GradientPaint,
  point: Vec,
  bounds: GradientBounds,
  swatches: Swatch[],
  context: GradientSampleContext = {},
): Rgba01 {
  const u = bounds.width ? (point.x - bounds.x) / bounds.width : 0.5;
  const v = bounds.height ? (point.y - bounds.y) / bounds.height : 0.5;
  let sampled: Rgba01;
  if (paint.gradientType === 'freeform') {
    sampled = sampleFreeform(paint, clamp01(u), clamp01(v), swatches);
  } else if (paint.gradientType === 'mesh') {
    sampled = sampleMesh(paint, clamp01(u), clamp01(v), swatches);
  } else if (paint.gradientType === 'radial') {
    const centre = paint.vector ? { x: paint.vector.x1, y: paint.vector.y1 } : { x: 0.5, y: 0.5 };
    const focal = paint.focal ?? centre;
    const radius = paint.vector
      ? Math.max(
          0.01,
          Math.hypot(paint.vector.x2 - paint.vector.x1, paint.vector.y2 - paint.vector.y1),
        )
      : 0.5;
    const aspect = paint.aspectRatio || 1;
    const d = Math.hypot((u - focal.x) / radius, ((v - focal.y) / radius) * aspect);
    sampled = sampleGradientStops(paint.stops, d, swatches);
  } else {
    let t: number;
    if (paint.strokeMode === 'along' && context.strokeU !== undefined) t = context.strokeU;
    else if (paint.strokeMode === 'across' && context.strokeV !== undefined) t = context.strokeV;
    else if (paint.vector) {
      const dx = paint.vector.x2 - paint.vector.x1;
      const dy = paint.vector.y2 - paint.vector.y1;
      const len2 = dx * dx + dy * dy || 1e-9;
      t = ((u - paint.vector.x1) * dx + (v - paint.vector.y1) * dy) / len2;
    } else {
      const rad = (paint.angle * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const extent = Math.abs(dx) + Math.abs(dy) || 1;
      t = 0.5 + ((u - 0.5) * dx + (v - 0.5) * dy) / extent;
    }
    sampled = sampleGradientStops(paint.stops, t, swatches);
  }
  if (paint.dither) {
    // Deterministic hash dither, ±0.5/255 per channel.
    const hash = Math.sin(point.x * 127.1 + point.y * 311.7) * 43758.5453;
    const noise = (hash - Math.floor(hash) - 0.5) / 255;
    sampled = {
      r: clamp01(sampled.r + noise),
      g: clamp01(sampled.g + noise),
      b: clamp01(sampled.b + noise),
      a: sampled.a,
    };
  }
  return sampled;
}
