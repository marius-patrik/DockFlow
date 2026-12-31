import { defaultFreeform } from './default-freeform';
import { gradientColorToRgba } from './gradient-color-to-rgba';
import { gradientStopColor } from './gradient-stop-color';
import type { Rgba01 } from './gradients';
import { clamp01 } from './gradients-clamp01';
import { mix } from './gradients-mix';
import type { FreeformPoint, GradientPaint, Swatch } from './model';
import { sampleGradientStops } from './sample-gradient-stops';

function segmentDistance(
  u: number,
  v: number,
  a: FreeformPoint,
  b: FreeformPoint,
): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-9;
  const t = clamp01(((u - a.x) * dx + (v - a.y) * dy) / len2);
  return { d: Math.hypot(u - (a.x + dx * t), v - (a.y + dy * t)), t };
}

/** Inverse-distance freeform sampling; spread 1..100 sharpens falloff. */
export function sampleFreeform(
  paint: GradientPaint,
  u: number,
  v: number,
  swatches: Swatch[],
): Rgba01 {
  const ff = defaultFreeform(paint);
  const power = 1 + (ff.spread / 100) * 5;
  const sources: { color: Rgba01; d: number }[] = [];
  const push = (p: FreeformPoint, d: number) =>
    sources.push({ color: gradientColorToRgba(gradientStopColor(p, swatches), p.opacity), d });
  if (ff.mode === 'lines' && ff.lines.length > 0) {
    for (const line of ff.lines) {
      for (let i = 0; i < line.stops.length - 1; i++) {
        const a = line.stops[i];
        const b = line.stops[i + 1];
        if (a === undefined || b === undefined) continue;
        const { d, t } = segmentDistance(u, v, a, b);
        sources.push({
          color: mix(
            gradientColorToRgba(gradientStopColor(a, swatches), a.opacity),
            gradientColorToRgba(gradientStopColor(b, swatches), b.opacity),
            t,
          ),
          d,
        });
      }
    }
  } else {
    for (const p of ff.points) push(p, Math.hypot(u - p.x, v - p.y));
  }
  if (sources.length === 0) return sampleGradientStops(paint.stops, u, swatches);
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    total = 0;
  for (const s of sources) {
    const w = 1 / (s.d ** power + 1e-6);
    r += s.color.r * w;
    g += s.color.g * w;
    b += s.color.b * w;
    a += s.color.a * w;
    total += w;
  }
  return { r: r / total, g: g / total, b: b / total, a: a / total };
}
