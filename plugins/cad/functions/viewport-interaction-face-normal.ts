import type { CadVec3 } from './viewport-types';

export function faceNormal(positions: number[], a: number, b: number, c: number): CadVec3 {
  const pa = [positions[a * 3] ?? 0, positions[a * 3 + 1] ?? 0, positions[a * 3 + 2] ?? 0];
  const pb = [positions[b * 3] ?? 0, positions[b * 3 + 1] ?? 0, positions[b * 3 + 2] ?? 0];
  const pc = [positions[c * 3] ?? 0, positions[c * 3 + 1] ?? 0, positions[c * 3 + 2] ?? 0];
  const u = [(pb[0] ?? 0) - (pa[0] ?? 0), (pb[1] ?? 0) - (pa[1] ?? 0), (pb[2] ?? 0) - (pa[2] ?? 0)];
  const v = [(pc[0] ?? 0) - (pa[0] ?? 0), (pc[1] ?? 0) - (pa[1] ?? 0), (pc[2] ?? 0) - (pa[2] ?? 0)];
  const n: CadVec3 = [
    (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
    (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
    (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
  ];
  const length = Math.hypot(n[0], n[1], n[2]);
  return length === 0 ? [0, 0, 0] : [n[0] / length, n[1] / length, n[2] / length];
}
