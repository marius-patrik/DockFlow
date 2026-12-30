import { mix } from './gradients-mix';
import { rgbaToHex } from './gradients-rgba-to-hex';
import { type GradientPaint, type MeshPoint, newId } from './model';
import { sampleGradientStops } from './sample-gradient-stops';

// --- Mesh ------------------------------------------------------------------
export function createGradientMesh(
  paint: GradientPaint,
  rows = 2,
  cols = 2,
  options: { appearance?: 'flat' | 'to-center' | 'to-edge'; highlight?: number } = {},
): GradientPaint {
  const r = Math.min(32, Math.max(1, Math.round(rows)));
  const c = Math.min(32, Math.max(1, Math.round(cols)));
  const base = paint.stops[0]?.color ?? '#4f8ff7';
  const end = paint.stops[paint.stops.length - 1]?.color ?? '#ffffff';
  const points: MeshPoint[] = [];
  for (let row = 0; row <= r; row++) {
    for (let col = 0; col <= c; col++) {
      const u = col / c;
      const v = row / r;
      const centre = 1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2);
      let f = u;
      if (options.appearance === 'to-center') f = centre;
      if (options.appearance === 'to-edge') f = 1 - centre;
      const sampled = sampleGradientStops(paint.stops, f, []);
      const highlight = (options.highlight ?? 0) / 100;
      const lit =
        highlight > 0
          ? mix(sampled, { r: 1, g: 1, b: 1, a: sampled.a }, centre * highlight)
          : sampled;
      points.push({
        id: newId('mesh'),
        x: u,
        y: v,
        color: row === 0 && col === 0 ? base : row === r && col === c ? end : rgbaToHex(lit),
        opacity: sampled.a,
      });
    }
  }
  return { ...paint, gradientType: 'mesh', mesh: { rows: r, cols: c, points } };
}
