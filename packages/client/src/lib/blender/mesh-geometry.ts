import type { BlenderMesh, Vec3 } from './scene-types';

/** Shared editable-mesh geometry queries (face normal/centroid, derived
 * edges) used by the operators, modifiers, exporter and viewport. */

export function faceNormal(mesh: BlenderMesh, face: number[]): Vec3 {
  // Newell normal: robust for ngons.
  const n: Vec3 = [0, 0, 0];
  for (let i = 0; i < face.length; i++) {
    const a = mesh.vertices[face[i] as number] as Vec3;
    const b = mesh.vertices[face[(i + 1) % face.length] as number] as Vec3;
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

export function faceCentroid(mesh: BlenderMesh, face: number[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const index of face) {
    const v = mesh.vertices[index] as Vec3;
    c[0] += v[0];
    c[1] += v[1];
    c[2] += v[2];
  }
  return [c[0] / face.length, c[1] / face.length, c[2] / face.length];
}

export function meshEdges(mesh: BlenderMesh): Array<[number, number]> {
  const seen = new Set<string>();
  const edges: Array<[number, number]> = [];
  for (const face of mesh.faces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push(a < b ? [a, b] : [b, a]);
      }
    }
  }
  return edges;
}
