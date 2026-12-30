import { gradientColorToRgba } from './gradient-color-to-rgba';
import { gradientStopColor } from './gradient-stop-color';
import type { Rgba01 } from './gradients';
import { clamp01 } from './gradients-clamp01';
import { mix } from './gradients-mix';
import type { GradientStop, Swatch } from './model';

/** Sample stops at t with midpoint-diamond easing between neighbours. */
export function sampleGradientStops(
  stopsIn: GradientStop[],
  t: number,
  swatches: Swatch[],
): Rgba01 {
  const stops = [...stopsIn].sort((a, b) => a.offset - b.offset);
  if (stops.length === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const clamped = clamp01(t);
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return { r: 0, g: 0, b: 0, a: 0 };
  if (clamped <= first.offset)
    return gradientColorToRgba(gradientStopColor(first, swatches), first.opacity);
  if (clamped >= last.offset)
    return gradientColorToRgba(gradientStopColor(last, swatches), last.opacity);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (a === undefined || b === undefined) continue;
    if (clamped < a.offset || clamped > b.offset) continue;
    const span = b.offset - a.offset || 1;
    let f = (clamped - a.offset) / span;
    const mid = Math.min(0.99, Math.max(0.01, a.midpoint ?? 0.5));
    // Midpoint diamond: colour is 50% mixed at the midpoint position.
    f = f <= mid ? (f / mid) * 0.5 : 0.5 + ((f - mid) / (1 - mid)) * 0.5;
    return mix(
      gradientColorToRgba(gradientStopColor(a, swatches), a.opacity),
      gradientColorToRgba(gradientStopColor(b, swatches), b.opacity),
      f,
    );
  }
  return gradientColorToRgba(gradientStopColor(last, swatches), last.opacity);
}
