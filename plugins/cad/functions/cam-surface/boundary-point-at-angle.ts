import type { Pt } from './cam-surface-model';

export function boundaryPointAtAngle(polygon: Pt[], centre: Pt, angle: number): Pt {
  const dir: Pt = [Math.cos(angle), Math.sin(angle)];
  let best: Pt = [centre[0] + dir[0], centre[1] + dir[1]];
  let bestT = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const edge: Pt = [b[0] - a[0], b[1] - a[1]];
    const det = dir[0] * edge[1] - dir[1] * edge[0];
    if (Math.abs(det) < 1e-12) continue;
    const rel: Pt = [a[0] - centre[0], a[1] - centre[1]];
    const t = (rel[0] * edge[1] - rel[1] * edge[0]) / det;
    const u = (rel[0] * dir[1] - rel[1] * dir[0]) / det;
    if (t > bestT && u >= 0 && u <= 1) {
      bestT = t;
      best = [centre[0] + dir[0] * t, centre[1] + dir[1] * t];
    }
  }
  return best;
}
