import { clamp } from './drawing-finish-clamp';
import { dist } from './drawing-finish-dist';
import type { Vec, WidthPoint } from './model';

/**
 * Variable-width profile from stylus pressure samples: width scales
 * with pressure around the base weight (mouse pressure 0.5 = base).
 * Positions are arc-length fractions; near-duplicate positions merge.
 */
export function pencilWidthPoints(
  points: Vec[],
  pressures: number[],
  baseWidth: number,
  variation = 100,
): WidthPoint[] {
  if (points.length < 2) return [];
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const prevPoint = points[i - 1] ?? { x: 0, y: 0 };
    const curPoint = points[i] ?? prevPoint;
    lengths.push((lengths[i - 1] ?? 0) + dist(prevPoint, curPoint));
  }
  const total = lengths[lengths.length - 1] || 1;
  const amount = clamp(variation, 0, 100) / 100;
  const out: WidthPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const pressure = clamp(pressures[i] ?? pressures[pressures.length - 1] ?? 0.5, 0, 1);
    const factor = 1 + amount * (pressure * 2 - 1);
    const width = Math.max(0.1, baseWidth * factor);
    const position = (lengths[i] ?? 0) / total;
    const last = out[out.length - 1];
    if (last && position - last.position < 0.02 && i < points.length - 1) {
      last.width = (last.width + width) / 2;
      continue;
    }
    out.push({ position, width });
  }
  const firstOut = out[0];
  const lastOut = out[out.length - 1];
  if (firstOut) firstOut.position = 0;
  if (lastOut) lastOut.position = 1;
  return out;
}
