import type { Vec3 } from '@dockflow/lib/pcb/model-mesh';

/** Fan-triangulate a polygon (vertex indices), dropping degenerate ears. */
export function triangulatePolygon(
  vertices: Vec3[],
  polygon: number[],
): Array<[number, number, number]> {
  const faces: Array<[number, number, number]> = [];
  for (let i = 1; i + 1 < polygon.length; i += 1) {
    const tri: [number, number, number] = [polygon[0]!, polygon[i]!, polygon[i + 1]!];
    if (new Set(tri).size < 3) continue;
    const [a, b, c] = tri.map((index) => vertices[index]!) as [Vec3, Vec3, Vec3];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const area2 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (area2 > 1e-12) faces.push(tri);
  }
  return faces;
}
