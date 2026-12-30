export function normalizeCloud(points: { x: number; y: number }[]): { x: number; y: number }[] {
  if (points.length === 0) return points;
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const scale = Math.max(
    Math.max(...points.map((p) => p.x)) - minX,
    Math.max(...points.map((p) => p.y)) - minY,
    1e-6,
  );
  return points.map((p) => ({ x: (p.x - minX) / scale, y: (p.y - minY) / scale }));
}
