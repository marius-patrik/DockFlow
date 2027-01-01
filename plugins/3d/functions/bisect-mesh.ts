import type { BlenderMesh, Vec3 } from './scene-types';

/** Bisect (.agents/requirements/blender-editor.md slice 5, parity §4): plane cut
 * with optional fill and clear-inner/outer. Pure operator executed
 * server-side via blender.meshOperator so the panel and MCP agents
 * share one path.
 *
 * Every face is clipped against the plane (Sutherland–Hodgman);
 * intersection vertices are shared per mesh edge so the cut loop is
 * watertight. Fill caps are built from the actual intersection
 * segments: segments are chained into loops (multiple disjoint loops
 * each get a cap) and fan-triangulated around their centroid, which
 * keeps concave cross-sections correct. */

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

export interface BisectOptions {
  /** Plane point and normal (normal need not be unit length). */
  point: Vec3;
  normal: Vec3;
  /** Cap the cut when a side is cleared. Default true. */
  fill?: boolean | undefined;
  /** Remove the side the normal points away from (negative side). */
  clearInner?: boolean;
  /** Remove the side the normal points toward (positive side). */
  clearOuter?: boolean;
}

const EPSILON = 1e-9;

export function bisectMesh(mesh: BlenderMesh, options: BisectOptions): BlenderMesh {
  const normalLength = length(options.normal);
  if (!(normalLength > 0)) throw new Error('Bisect plane normal must be non-zero');
  if (options.clearInner && options.clearOuter) {
    throw new Error('Bisect cannot clear both inner and outer');
  }
  const normal = scale(options.normal, 1 / normalLength);
  const distance = (vertex: number) =>
    dot(sub(mesh.vertices[vertex] as Vec3, options.point), normal);

  const vertices: Vec3[] = mesh.vertices.map((v) => [...v] as Vec3);
  // Shared intersection vertex per undirected mesh edge.
  const intersection = new Map<string, number>();
  const intersectionPoint = (a: number, b: number): number => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    let point = intersection.get(key);
    if (point === undefined) {
      const da = distance(a);
      const db = distance(b);
      const t = da / (da - db || 1);
      vertices.push(lerp(mesh.vertices[a] as Vec3, mesh.vertices[b] as Vec3, t));
      point = vertices.length - 1;
      intersection.set(key, point);
    }
    return point;
  };

  // Clip one face to a half-space; `keepPositive` selects the side.
  // Returns the clipped polygon (possibly empty). Vertices exactly on
  // the plane count as inside both sides, so a plane through existing
  // vertices splits cleanly without duplicate points.
  const clip = (face: number[], keepPositive: boolean): number[] => {
    const inside = (vertex: number) => {
      const d = distance(vertex);
      return keepPositive ? d >= -EPSILON : d <= EPSILON;
    };
    const polygon: number[] = [];
    face.forEach((vertex, i) => {
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const vertexInside = inside(vertex);
      const prevInside = inside(prev);
      if (vertexInside !== prevInside) polygon.push(intersectionPoint(prev, vertex));
      if (vertexInside) polygon.push(vertex);
    });
    return polygon.filter((v, i) => v !== polygon[(i + 1) % polygon.length]);
  };

  const faces: number[][] = [];
  // Intersection segments from faces the plane actually crosses, used
  // to chain fill-cap loops. A segment is the pair of cut vertices on
  // one original face.
  const segments: Array<[number, number]> = [];
  for (const face of mesh.faces) {
    const distances = face.map(distance);
    const crosses = distances.some((d) => d > EPSILON) && distances.some((d) => d < -EPSILON);
    if (!crosses) {
      const positive = distances.some((d) => d > EPSILON);
      const negative = distances.some((d) => d < -EPSILON);
      if (positive && options.clearOuter) continue;
      if (negative && options.clearInner) continue;
      if (!positive && !negative && (options.clearInner || options.clearOuter)) continue;
      faces.push([...face]);
      continue;
    }
    const cutPoints: number[] = [];
    face.forEach((vertex, i) => {
      const next = face[(i + 1) % face.length] as number;
      const dHere = distances[i] as number;
      const dNext = distances[(i + 1) % face.length] as number;
      if ((dHere > EPSILON && dNext < -EPSILON) || (dHere < -EPSILON && dNext > EPSILON)) {
        cutPoints.push(intersectionPoint(vertex, next));
      } else if (Math.abs(dHere) <= EPSILON && Math.abs(dNext) > EPSILON) {
        cutPoints.push(vertex);
      }
    });
    const uniqueCut = [...new Set(cutPoints)];
    if (uniqueCut.length === 2) segments.push([uniqueCut[0] as number, uniqueCut[1] as number]);
    if (!options.clearOuter) {
      const kept = clip(face, true);
      if (new Set(kept).size >= 3) faces.push(kept);
    }
    if (!options.clearInner) {
      const kept = clip(face, false);
      if (new Set(kept).size >= 3) faces.push(kept);
    }
  }
  if (segments.length === 0) {
    throw new Error('Bisect plane does not cut the mesh');
  }

  const clearing = options.clearInner || options.clearOuter;
  if (clearing && options.fill !== false) {
    // Cap normal faces away from the kept material: clearing the
    // outer (positive) side keeps negative material, so the cap
    // faces +normal, and vice versa.
    const capNormal = options.clearOuter ? normal : scale(normal, -1);
    for (const loop of chainSegmentLoops(segments)) {
      faces.push(...capLoopFaces(vertices, loop, capNormal));
    }
  }

  // Compact away cleared-side vertices.
  const remap = new Map<number, number>();
  const kept: Vec3[] = [];
  const canonical = (v: number): number => {
    let index = remap.get(v);
    if (index === undefined) {
      index = kept.length;
      kept.push(vertices[v] as Vec3);
      remap.set(v, index);
    }
    return index;
  };
  return {
    vertices: kept,
    faces: faces.map((face) => face.map(canonical)).filter((face) => new Set(face).size >= 3),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

/** Chain intersection segments into closed loops by shared endpoints.
 * Open chains (cut through a boundary) are dropped: no cap can close
 * them. */
function chainSegmentLoops(segments: Array<[number, number]>): number[][] {
  const adjacency = new Map<number, number[]>();
  for (const [a, b] of segments) {
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
  }
  const used = new Set<string>();
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const loops: number[][] = [];
  for (const [startA, startB] of segments) {
    if (used.has(key(startA, startB))) continue;
    const loop: number[] = [startA, startB];
    used.add(key(startA, startB));
    let previous = startA;
    let current = startB;
    while (current !== startA) {
      const next = (adjacency.get(current) ?? []).find(
        (candidate) => candidate !== previous && !used.has(key(current, candidate)),
      );
      if (next === undefined) break;
      used.add(key(current, next));
      previous = current;
      current = next;
      if (current !== startA) loop.push(current);
    }
    if (current === startA && loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** Fan-triangulate one cut loop around its centroid (appended to
 * `vertices`), oriented toward `capNormal`. */
function capLoopFaces(vertices: Vec3[], loop: number[], capNormal: Vec3): number[][] {
  const centroid = loop.reduce<Vec3>(
    (sum, v) => add(sum, scale(vertices[v] as Vec3, 1 / loop.length)),
    [0, 0, 0],
  );
  vertices.push(centroid);
  const centreIndex = vertices.length - 1;
  return loop.map((v, i) => {
    const next = loop[(i + 1) % loop.length] as number;
    const a = sub(vertices[v] as Vec3, centroid);
    const b = sub(vertices[next] as Vec3, centroid);
    const triNormal: Vec3 = [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    return dot(triNormal, capNormal) < 0 ? [next, v, centreIndex] : [v, next, centreIndex];
  });
}
