import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { dot } from './dot';
import { expandFormSymmetry } from './expand-form-symmetry';
import { formEdges } from './form-edges';
import type { Vec3 } from './form-types';
import { length } from './length';
import { scale } from './scale';
import { sub } from './sub';
import { trianglesIntersect } from './triangles-intersect';

/**
 * Validation readout: closed/open, boundary/non-manifold edges,
 * star points (extraordinary valence), T-junctions (vertex lying
 * on a foreign edge), self-intersection pairs, Euler number.
 */
export function validateForm(body: CadFormBody) {
  const expanded = expandFormSymmetry(body);
  const edges = formEdges(expanded);
  const boundaryEdges = edges.filter((edge) => edge.boundary).length;
  const nonManifoldEdges = edges.filter((edge) => edge.faces.length > 2).length;
  const valence = new Map<number, number>();
  for (const edge of edges) {
    valence.set(edge.a, (valence.get(edge.a) ?? 0) + 1);
    valence.set(edge.b, (valence.get(edge.b) ?? 0) + 1);
  }
  const boundaryVertices = new Set(
    edges.filter((edge) => edge.boundary).flatMap((edge) => [edge.a, edge.b]),
  );
  const starPoints = [...valence.entries()]
    .filter(([vertex, degree]) => !boundaryVertices.has(vertex) && degree !== 4)
    .map(([vertex]) => vertex);
  let tJunctions = 0;
  expanded.vertices.forEach((vertex, index) => {
    for (const edge of edges) {
      if (edge.a === index || edge.b === index) continue;
      const a = expanded.vertices[edge.a] as Vec3;
      const b = expanded.vertices[edge.b] as Vec3;
      const ab = sub(b, a);
      const t = dot(sub(vertex, a), ab) / Math.max(1e-12, dot(ab, ab));
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      const projected = add(a, scale(ab, t));
      if (length(sub(vertex, projected)) < 1e-6) tJunctions++;
    }
  });
  const triangles: Array<{ indices: number[]; points: Vec3[] }> = [];
  for (const face of expanded.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const indices = [face[0] as number, face[i] as number, face[i + 1] as number];
      triangles.push({ indices, points: indices.map((v) => expanded.vertices[v] as Vec3) });
    }
  }
  let selfIntersections = 0;
  for (let i = 0; i < triangles.length; i++) {
    for (let j = i + 1; j < triangles.length; j++) {
      const first = triangles[i] as (typeof triangles)[number];
      const second = triangles[j] as (typeof triangles)[number];
      if (first.indices.some((v) => second.indices.includes(v))) continue;
      if (trianglesIntersect(first.points, second.points)) selfIntersections++;
    }
  }
  const warnings: string[] = [];
  if (nonManifoldEdges) warnings.push(`${nonManifoldEdges} non-manifold edges`);
  if (tJunctions) warnings.push(`${tJunctions} T-junctions on foreign edges`);
  if (selfIntersections) warnings.push(`${selfIntersections} self-intersecting face pairs`);
  return {
    vertices: expanded.vertices.length,
    faces: expanded.faces.length,
    edges: edges.length,
    closed: boundaryEdges === 0 && expanded.faces.length > 0,
    boundaryEdges,
    nonManifoldEdges,
    starPoints,
    tJunctions,
    selfIntersections,
    euler: expanded.vertices.length - edges.length + expanded.faces.length,
    warnings,
  };
}
