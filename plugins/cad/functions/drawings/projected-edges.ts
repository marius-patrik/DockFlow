import { add } from './add';
import { dot } from './dot';
import type { DrawingEdge, ProjectedPoint, Triangle, Vec3, ViewBasis } from './drawing-types';
import { project } from './project';
import { scale3 } from './scale3';

/** Feature/silhouette/tangent edges with hidden-line classification. */
export function projectedEdges(
  triangles: Triangle[],
  basis: ViewBasis,
  warnings: string[],
): DrawingEdge[] {
  const key = (p: Vec3) => p.map((c) => Math.round(c * 1000)).join(',');
  const edgeMap = new Map<
    string,
    { a: Vec3; b: Vec3; normals: [Vec3, ...Vec3[]]; triangleIndexes: number[] }
  >();
  triangles.forEach((triangle, triangleIndex) => {
    for (let e = 0; e < 3; e++) {
      const a = triangle.points[e]!;
      const b = triangle.points[(e + 1) % 3]!;
      const ka = key(a);
      const kb = key(b);
      const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const existing = edgeMap.get(id);
      if (existing) {
        existing.normals.push(triangle.normal);
        existing.triangleIndexes.push(triangleIndex);
      } else {
        edgeMap.set(id, { a, b, normals: [triangle.normal], triangleIndexes: [triangleIndex] });
      }
    }
  });

  const projectedTriangles = triangles.map((triangle) =>
    triangle.points.map((point) => project(point, basis)),
  );
  const edges = [...edgeMap.values()];
  const occluded = (mid: ProjectedPoint, own: Set<number>): boolean => {
    const stride = Math.max(1, Math.floor(projectedTriangles.length / 4000));
    for (let t = 0; t < projectedTriangles.length; t += stride) {
      if (own.has(t)) continue;
      const [p0, p1, p2] = projectedTriangles[t]! as [
        ProjectedPoint,
        ProjectedPoint,
        ProjectedPoint,
      ];
      const denom =
        (p1.xy[1] - p2.xy[1]) * (p0.xy[0] - p2.xy[0]) +
        (p2.xy[0] - p1.xy[0]) * (p0.xy[1] - p2.xy[1]);
      if (Math.abs(denom) < 1e-12) continue;
      const alpha =
        ((p1.xy[1] - p2.xy[1]) * (mid.xy[0] - p2.xy[0]) +
          (p2.xy[0] - p1.xy[0]) * (mid.xy[1] - p2.xy[1])) /
        denom;
      const beta =
        ((p2.xy[1] - p0.xy[1]) * (mid.xy[0] - p2.xy[0]) +
          (p0.xy[0] - p2.xy[0]) * (mid.xy[1] - p2.xy[1])) /
        denom;
      const gamma = 1 - alpha - beta;
      if (alpha < -1e-9 || beta < -1e-9 || gamma < -1e-9) continue;
      const depth = alpha * p0.depth + beta * p1.depth + gamma * p2.depth;
      if (depth > mid.depth + 1e-4) return true;
    }
    return false;
  };

  const result: DrawingEdge[] = [];
  const MaxEdges = 20000;
  if (edges.length > MaxEdges)
    warnings.push(`view edge count ${edges.length} capped at ${MaxEdges} for drawing generation`);
  for (const edge of edges.slice(0, MaxEdges)) {
    const [n0, n1] = edge.normals;
    const boundary = edge.normals.length === 1;
    const dihedral = n1 ? Math.acos(Math.min(1, Math.max(-1, dot(n0, n1)))) : Math.PI;
    const silhouette =
      n1 !== undefined && dot(n0, basis.w) * dot(n1, basis.w) < 0 && dihedral > 0.05;
    const tangent = !boundary && dihedral <= 0.26 && !silhouette;
    if (!boundary && !silhouette && !tangent && dihedral <= 0.26) continue;
    const a = project(edge.a, basis);
    const b = project(edge.b, basis);
    if (Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) < 1e-9) continue;
    const mid: ProjectedPoint = {
      xy: [(a.xy[0] + b.xy[0]) / 2, (a.xy[1] + b.xy[1]) / 2],
      depth: (a.depth + b.depth) / 2,
      model: scale3(add(edge.a, edge.b), 0.5),
    };
    const hidden = occluded(mid, new Set(edge.triangleIndexes));
    result.push({ a, b, cls: tangent ? 'tangent' : hidden ? 'hidden' : 'visible' });
  }
  return result;
}
