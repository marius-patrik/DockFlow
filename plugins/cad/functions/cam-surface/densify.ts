export function densify<T extends { x: number; y: number }>(points: T[], step: number): T[] {
  if (points.length < 2) return points;
  const out: T[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.ceil(dist / Math.max(step, 0.1)));
    for (let s = 1; s <= count; s++)
      out.push({ ...b, x: a.x + ((b.x - a.x) * s) / count, y: a.y + ((b.y - a.y) * s) / count });
  }
  return out;
}
