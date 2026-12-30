import { num } from './num';

/** Point-in-closed-triangle-mesh by +X ray parity. */
export function pointInMesh(
  point: [number, number, number],
  positions: number[],
  indices: number[],
): boolean {
  // Deterministic jitter so rays through shared triangle edges/diagonals
  // do not double- or zero-count (symmetric element centres hit them).
  const py = point[1] + 1e-7 * (1 + Math.abs(point[1]));
  const pz = point[2] + 3e-7 * (1 + Math.abs(point[2]));
  let crossings = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = num(indices, t) * 3;
    const b = num(indices, t + 1) * 3;
    const c = num(indices, t + 2) * 3;
    const ay = num(positions, a + 1);
    const az = num(positions, a + 2);
    const by = num(positions, b + 1);
    const bz = num(positions, b + 2);
    const cy = num(positions, c + 1);
    const cz = num(positions, c + 2);
    const det = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
    if (Math.abs(det) < 1e-14) continue;
    const u = ((py - ay) * (cz - az) - (cy - ay) * (pz - az)) / det;
    const v = ((by - ay) * (pz - az) - (py - ay) * (bz - az)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const x =
      num(positions, a) +
      u * (num(positions, b) - num(positions, a)) +
      v * (num(positions, c) - num(positions, a));
    if (x > point[0]) crossings++;
  }
  return crossings % 2 === 1;
}
