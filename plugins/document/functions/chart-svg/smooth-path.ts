import { num } from './num';

export function smoothPath(points: { x: number; y: number }[], smoothing: boolean): string {
  if (points.length === 0) return '';
  if (!smoothing || points.length < 3) {
    return points
      .map((point, index) => `${index === 0 ? 'M' : 'L'} ${num(point.x)} ${num(point.y)}`)
      .join(' ');
  }
  let path = `M ${num(points[0]!.x)} ${num(points[0]!.y)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const prev = points[Math.max(0, index - 1)]!;
    const current = points[index]!;
    const next = points[index + 1]!;
    const after = points[Math.min(points.length - 1, index + 2)]!;
    const c1x = current.x + (next.x - prev.x) / 6;
    const c1y = current.y + (next.y - prev.y) / 6;
    const c2x = next.x - (after.x - current.x) / 6;
    const c2y = next.y - (after.y - current.y) / 6;
    path += ` C ${num(c1x)} ${num(c1y)}, ${num(c2x)} ${num(c2y)}, ${num(next.x)} ${num(next.y)}`;
  }
  return path;
}
