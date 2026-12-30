import { dist } from './draw-recognition-dist';

export function cloudDistance(
  a: { x: number; y: number }[],
  b: { x: number; y: number }[],
): number {
  const mean = (from: { x: number; y: number }[], to: { x: number; y: number }[]) =>
    from.reduce((sum, p) => sum + Math.min(...to.map((q) => dist(p, q))), 0) /
    Math.max(from.length, 1);
  return (mean(a, b) + mean(b, a)) / 2;
}
