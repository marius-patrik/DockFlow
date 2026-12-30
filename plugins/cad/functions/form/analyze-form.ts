import { add } from './add';
import { cross } from './cross';
import { dot } from './dot';
import { edgeFaceCounts } from './edge-face-counts';
import type { FormAnalysis } from './form-analysis-types';
import type { FormNet, Vec3 } from './form-types';
import { length } from './length';
import { scale } from './scale';
import { segmentHitsTriangle } from './segment-hits-triangle';
import { sub } from './sub';
import { triangulate } from './triangulate';

/** Topology + geometry analysis; star/T-junction/self-intersection. */
export function analyzeForm(net: FormNet): FormAnalysis {
  const warnings: string[] = [];
  const counts = edgeFaceCounts(net);
  const boundaryEdgeCount = [...counts.values()].filter((c) => c !== 2).length;
  const valence = new Map<number, number>();
  for (const key of counts.keys()) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    valence.set(a, (valence.get(a) ?? 0) + 1);
    valence.set(b, (valence.get(b) ?? 0) + 1);
  }
  const boundaryVertices = new Set<number>();
  for (const [key, count] of counts) {
    if (count !== 2) for (const part of key.split('-')) boundaryVertices.add(Number(part));
  }
  const starPoints = [...valence.entries()]
    .filter(([vertex, degree]) => degree !== 4 && !boundaryVertices.has(vertex))
    .map(([vertex]) => vertex)
    .sort((a, b) => a - b);
  const tJunctions: FormAnalysis['tJunctions'] = [];
  for (const key of counts.keys()) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    const pa = net.vertices[a] as Vec3;
    const pb = net.vertices[b] as Vec3;
    const edge = sub(pb, pa);
    const edgeLength2 = dot(edge, edge);
    if (edgeLength2 === 0) continue;
    net.vertices.forEach((p, vertex) => {
      if (vertex === a || vertex === b) return;
      const t = dot(sub(p, pa), edge) / edgeLength2;
      if (t <= 1e-9 || t >= 1 - 1e-9) return;
      const projected = add(pa, scale(edge, t));
      if (length(sub(p, projected)) < 1e-7) tJunctions.push({ vertex, edge: [a, b] });
    });
  }
  const triangles = triangulate(net);
  const triangleIds: Array<[number, number, number]> = [];
  for (const face of net.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      triangleIds.push([face[0] as number, face[i] as number, face[i + 1] as number]);
    }
  }
  const selfIntersections: Array<[number, number]> = [];
  const cap = 400;
  if (triangles.length > cap) {
    warnings.push(`self-intersection check bounded to first ${cap} triangles`);
  }
  const checked = triangles.slice(0, cap);
  const bounds = checked.map((tri) => ({
    min: [0, 1, 2].map((axis) => Math.min(...tri.map((p) => p[axis] as number))),
    max: [0, 1, 2].map((axis) => Math.max(...tri.map((p) => p[axis] as number))),
  }));
  for (let i = 0; i < checked.length; i++) {
    for (let j = i + 1; j < checked.length; j++) {
      const a = checked[i] as [Vec3, Vec3, Vec3];
      const b = checked[j] as [Vec3, Vec3, Vec3];
      const idsA = triangleIds[i] as [number, number, number];
      const idsB = triangleIds[j] as [number, number, number];
      if (idsA.some((id) => idsB.includes(id))) continue;
      const boundA = bounds[i] as { min: number[]; max: number[] };
      const boundB = bounds[j] as { min: number[]; max: number[] };
      if (
        [0, 1, 2].some(
          (axis) =>
            (boundA.max[axis] as number) < (boundB.min[axis] as number) ||
            (boundB.max[axis] as number) < (boundA.min[axis] as number),
        )
      )
        continue;
      const hits =
        a.some((p, k) => segmentHitsTriangle(p, a[(k + 1) % 3] as Vec3, b)) ||
        b.some((p, k) => segmentHitsTriangle(p, b[(k + 1) % 3] as Vec3, a));
      if (hits) selfIntersections.push([i, j]);
    }
  }
  let area = 0;
  let volume = 0;
  for (const [a, b, c] of triangles) {
    area += length(cross(sub(b, a), sub(c, a))) / 2;
    volume += dot(a, cross(b, c)) / 6;
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of net.vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, p[axis] as number);
      max[axis] = Math.max(max[axis] as number, p[axis] as number);
    }
  }
  if (selfIntersections.length > 0) {
    warnings.push(`form self-intersects in ${selfIntersections.length} triangle pair(s)`);
  }
  return {
    vertexCount: net.vertices.length,
    faceCount: net.faces.length,
    edgeCount: counts.size,
    closed: net.faces.length > 0 && boundaryEdgeCount === 0,
    boundaryEdgeCount,
    starPoints,
    tJunctions,
    selfIntersections,
    area,
    volume: Math.abs(volume),
    bbox: { min, max },
    creaseCount: net.creases.length,
    warnings,
  };
}
