import { gradientColorToRgba } from './gradient-color-to-rgba';
import { gradientStopColor } from './gradient-stop-color';
import type { Rgba01 } from './gradients';
import { clamp01 } from './gradients-clamp01';
import { mix } from './gradients-mix';
import type { GradientPaint, MeshPoint, Swatch } from './model';
import { sampleGradientStops } from './sample-gradient-stops';

export function sampleMesh(paint: GradientPaint, u: number, v: number, swatches: Swatch[]): Rgba01 {
  const mesh = paint.mesh;
  if (!mesh || mesh.points.length === 0) return sampleGradientStops(paint.stops, u, swatches);
  const { rows, cols, points } = mesh;
  const at = (row: number, col: number): MeshPoint =>
    points[Math.min(rows, Math.max(0, row)) * (cols + 1) + Math.min(cols, Math.max(0, col))] ??
    points[points.length - 1] ?? { id: '', x: 0, y: 0, color: '#000000', opacity: 1 };
  const cu = clamp01(u) * cols;
  const cv = clamp01(v) * rows;
  const col = Math.min(cols - 1, Math.floor(cu));
  const row = Math.min(rows - 1, Math.floor(cv));
  let fu = cu - col;
  let fv = cv - row;
  // Handle falloff: handles bend the interpolation weights.
  const tl = at(row, col);
  const bend = (handle?: { x: number; y: number }) =>
    handle ? Math.min(0.45, Math.hypot(handle.x, handle.y)) : 0;
  const bx = bend(tl.handleOut);
  const by = bend(tl.handleIn);
  if (bx > 0) fu = clamp01(fu + Math.sin(fu * Math.PI) * bx * 0.5);
  if (by > 0) fv = clamp01(fv + Math.sin(fv * Math.PI) * by * 0.5);
  const c = (p: MeshPoint) => gradientColorToRgba(gradientStopColor(p, swatches), p.opacity);
  return mix(
    mix(c(at(row, col)), c(at(row, col + 1)), fu),
    mix(c(at(row + 1, col)), c(at(row + 1, col + 1)), fu),
    fv,
  );
}
