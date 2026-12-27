import { faceNormal, meshEdges } from './mesh-geometry';
import type { BlenderMesh, Vec3 } from './scene-types';

/** Knife tool (docs/plans/blender-editor.md slice 6, parity §4).
 *
 * Blender's knife is defined in view space: the clicked polyline is
 * extruded along the view direction into a cutting ribbon, and every
 * face the ribbon crosses gains a chord that splits it. That is the
 * model here — `points` are object-local clicks, `viewDirection` the
 * camera direction into the scene (derived from the face under the
 * first point when omitted, so MCP callers can pass surface points
 * only). Occlusion is a depth test: a chord whose midpoint is hidden
 * behind another face is dropped unless `cutThrough` is set, which
 * cuts the back faces too. Chord endpoints landing on existing edges
 * are inserted into every face sharing that edge, so no T-junctions
 * remain. Interior endpoints fan-triangulate their face around the
 * new vertex, as Blender does. Pure and deterministic; the server
 * executes it through blender.meshOperator (auto-MCP). */

export interface KnifeOptions {
  points: Vec3[];
  viewDirection?: Vec3;
  cutThrough?: boolean;
  snap?: 'none' | 'vertex' | 'midpoint';
  snapDistance?: number;
  /** Snap segment direction in the view plane to this increment. */
  angleSnapDegrees?: number;
  /** Axis cut: constrain every segment to this axis. */
  axis?: 0 | 1 | 2 | null;
}

const EPS = 1e-9;
const TOL = 1e-7;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));

type Vec2 = [number, number];

/** Orthonormal basis (u, v) of the plane perpendicular to `d`. */
function viewBasis(d: Vec3): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = normalize(cross(helper, d));
  return [u, cross(d, u)];
}

function snapPoints(mesh: BlenderMesh, points: Vec3[], options: KnifeOptions): Vec3[] {
  if (!options.snap || options.snap === 'none') return points;
  const limit = options.snapDistance ?? 0.25;
  const targets: Vec3[] =
    options.snap === 'vertex'
      ? mesh.vertices
      : meshEdges(mesh).map(([a, b]) =>
          scale(add(mesh.vertices[a] as Vec3, mesh.vertices[b] as Vec3), 0.5),
        );
  return points.map((point) => {
    let best: Vec3 | null = null;
    let bestDistance = limit;
    for (const target of targets) {
      const distance = length(sub(point, target));
      if (distance < bestDistance) {
        bestDistance = distance;
        best = target;
      }
    }
    return best ? ([...best] as Vec3) : point;
  });
}

/** Axis cut / angle constrain, applied segment by segment so each
 * adjusted endpoint anchors the next segment. */
function constrainPoints(points: Vec3[], direction: Vec3, options: KnifeOptions): Vec3[] {
  if (options.axis === undefined || options.axis === null) {
    if (!options.angleSnapDegrees || options.angleSnapDegrees <= 0) return points;
  }
  const [u, v] = viewBasis(direction);
  const increment = ((options.angleSnapDegrees ?? 15) * Math.PI) / 180;
  const result: Vec3[] = [points[0] as Vec3];
  for (let i = 1; i < points.length; i++) {
    const previous = result[i - 1] as Vec3;
    const delta = sub(points[i] as Vec3, previous);
    if (options.axis !== undefined && options.axis !== null) {
      const constrained: Vec3 = [0, 0, 0];
      constrained[options.axis] = delta[options.axis];
      result.push(add(previous, constrained));
      continue;
    }
    const along = dot(delta, direction);
    const x = dot(delta, u);
    const y = dot(delta, v);
    const radius = Math.hypot(x, y);
    const angle = Math.round(Math.atan2(y, x) / increment) * increment;
    result.push(
      add(
        previous,
        add(
          scale(direction, along),
          add(scale(u, radius * Math.cos(angle)), scale(v, radius * Math.sin(angle))),
        ),
      ),
    );
  }
  return result;
}

/** Parameter intervals of segment a-b (2D) lying inside a polygon. */
function segmentPolygonIntervals(a: Vec2, b: Vec2, polygon: Vec2[]): Array<[number, number]> {
  const params = [0, 1];
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i] as Vec2;
    const q = polygon[(i + 1) % polygon.length] as Vec2;
    const e: Vec2 = [q[0] - p[0], q[1] - p[1]];
    const denominator = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(denominator) < EPS) continue;
    const t = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / denominator;
    const s = ((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / denominator;
    if (t > EPS && t < 1 - EPS && s >= -EPS && s <= 1 + EPS) params.push(t);
  }
  params.sort((x, y) => x - y);
  const inside = (point: Vec2): boolean => {
    // Even-odd ray cast; boundary counts as inside.
    let result = false;
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i] as Vec2;
      const q = polygon[(i + 1) % polygon.length] as Vec2;
      const e: Vec2 = [q[0] - p[0], q[1] - p[1]];
      const edgeLength = Math.hypot(e[0], e[1]);
      if (edgeLength > EPS) {
        const distance =
          Math.abs((point[0] - p[0]) * e[1] - (point[1] - p[1]) * e[0]) / edgeLength;
        const along = ((point[0] - p[0]) * e[0] + (point[1] - p[1]) * e[1]) / edgeLength;
        if (distance < TOL && along >= -TOL && along <= edgeLength + TOL) return true;
      }
      if (p[1] > point[1] !== q[1] > point[1]) {
        const x = p[0] + ((point[1] - p[1]) / (q[1] - p[1])) * (q[0] - p[0]);
        if (point[0] < x) result = !result;
      }
    }
    return result;
  };
  const intervals: Array<[number, number]> = [];
  for (let i = 0; i < params.length - 1; i++) {
    const t0 = params[i] as number;
    const t1 = params[i + 1] as number;
    if (t1 - t0 < EPS) continue;
    const mid: Vec2 = [a[0] + d[0] * ((t0 + t1) / 2), a[1] + d[1] * ((t0 + t1) / 2)];
    if (inside(mid)) intervals.push([t0, t1]);
  }
  return intervals;
}

/** Ray-triangle distance (Möller–Trumbore), null on miss. */
function rayTriangle(origin: Vec3, direction: Vec3, a: Vec3, b: Vec3, c: Vec3): number | null {
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const p = cross(direction, e2);
  const determinant = dot(e1, p);
  if (Math.abs(determinant) < EPS) return null;
  const inverse = 1 / determinant;
  const t = sub(origin, a);
  const u = dot(t, p) * inverse;
  if (u < -EPS || u > 1 + EPS) return null;
  const q = cross(t, e1);
  const v = dot(direction, q) * inverse;
  if (v < -EPS || u + v > 1 + EPS) return null;
  const distance = dot(e2, q) * inverse;
  return distance > TOL ? distance : null;
}

/** True when another face sits between the chord and the viewer. */
function occluded(mesh: BlenderMesh, faceIndex: number, midpoint: Vec3, direction: Vec3): boolean {
  const towardViewer = scale(direction, -1);
  for (let f = 0; f < mesh.faces.length; f++) {
    if (f === faceIndex) continue;
    const face = mesh.faces[f] as number[];
    for (let i = 1; i < face.length - 1; i++) {
      const hit = rayTriangle(
        midpoint,
        towardViewer,
        mesh.vertices[face[0] as number] as Vec3,
        mesh.vertices[face[i] as number] as Vec3,
        mesh.vertices[face[i + 1] as number] as Vec3,
      );
      if (hit !== null) return true;
    }
  }
  return false;
}

interface Chord {
  a: Vec3;
  b: Vec3;
}

/** Chords the ribbon cuts into one face, lifted back onto its plane. */
function faceChords(
  mesh: BlenderMesh,
  faceIndex: number,
  points: Vec3[],
  direction: Vec3,
  cutThrough: boolean,
): Chord[] {
  const face = mesh.faces[faceIndex] as number[];
  const normal = faceNormal(mesh, face);
  const facing = dot(normal, direction);
  if (Math.abs(facing) < 1e-9) return [];
  const [u, v] = viewBasis(direction);
  const project = (p: Vec3): Vec2 => [dot(p, u), dot(p, v)];
  const polygon = face.map((index) => project(mesh.vertices[index] as Vec3));
  const anchor = mesh.vertices[face[0] as number] as Vec3;
  const lift = (point: Vec2): Vec3 => {
    const base = add(scale(u, point[0]), scale(v, point[1]));
    const s = dot(sub(anchor, base), normal) / facing;
    return add(base, scale(direction, s));
  };
  const chords: Chord[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = project(points[i] as Vec3);
    const b = project(points[i + 1] as Vec3);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < EPS) continue;
    for (const [t0, t1] of segmentPolygonIntervals(a, b, polygon)) {
      const chord: Chord = {
        a: lift([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]),
        b: lift([a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]),
      };
      if (length(sub(chord.a, chord.b)) < TOL) continue;
      const duplicate = chords.some(
        (other) =>
          (length(sub(other.a, chord.a)) < TOL && length(sub(other.b, chord.b)) < TOL) ||
          (length(sub(other.a, chord.b)) < TOL && length(sub(other.b, chord.a)) < TOL),
      );
      if (duplicate) continue;
      if (!cutThrough && occluded(mesh, faceIndex, scale(add(chord.a, chord.b), 0.5), direction))
        continue;
      chords.push(chord);
    }
  }
  return chords;
}

/** Working mesh with vertex deduplication for cut points. */
class CutMesh {
  vertices: Vec3[];
  constructor(mesh: BlenderMesh) {
    this.vertices = mesh.vertices.map((v) => [...v] as Vec3);
  }
  vertexAt(point: Vec3): number {
    for (let i = 0; i < this.vertices.length; i++) {
      if (length(sub(this.vertices[i] as Vec3, point)) < TOL) return i;
    }
    this.vertices.push([...point] as Vec3);
    return this.vertices.length - 1;
  }
}

/** Position of a point on a polygon boundary, or -1 when interior.
 * Returns the polygon with the point inserted plus its index. */
function locateOnBoundary(
  cut: CutMesh,
  polygon: number[],
  point: Vec3,
): { polygon: number[]; index: number } {
  for (let i = 0; i < polygon.length; i++) {
    if (length(sub(cut.vertices[polygon[i] as number] as Vec3, point)) < TOL)
      return { polygon, index: i };
  }
  for (let i = 0; i < polygon.length; i++) {
    const a = cut.vertices[polygon[i] as number] as Vec3;
    const b = cut.vertices[polygon[(i + 1) % polygon.length] as number] as Vec3;
    const edge = sub(b, a);
    const edgeLength = length(edge);
    if (edgeLength < EPS) continue;
    const t = dot(sub(point, a), edge) / (edgeLength * edgeLength);
    if (t <= EPS || t >= 1 - EPS) continue;
    if (length(sub(point, add(a, scale(edge, t)))) < TOL) {
      const inserted = [...polygon.slice(0, i + 1), cut.vertexAt(point), ...polygon.slice(i + 1)];
      return { polygon: inserted, index: i + 1 };
    }
  }
  return { polygon, index: -1 };
}

/** Fan-triangulate a polygon around an interior vertex. */
function fanAround(cut: CutMesh, polygon: number[], centre: number): number[][] {
  const triangles: number[][] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i] as number;
    const b = polygon[(i + 1) % polygon.length] as number;
    if (a === centre || b === centre) continue;
    const area =
      length(
        cross(
          sub(cut.vertices[a] as Vec3, cut.vertices[centre] as Vec3),
          sub(cut.vertices[b] as Vec3, cut.vertices[centre] as Vec3),
        ),
      ) / 2;
    if (area > EPS) triangles.push([centre, a, b]);
  }
  return triangles;
}

/** Split one polygon by a chord known to lie inside it. */
function splitPolygon(cut: CutMesh, polygon: number[], chord: Chord): number[][] {
  const first = locateOnBoundary(cut, polygon, chord.a);
  const second = locateOnBoundary(cut, first.polygon, chord.b);
  const poly = second.polygon;
  const ia = first.index;
  const ib = second.index;
  if (ia >= 0 && ib >= 0) {
    if (ia === ib) return [poly];
    const [lo, hi] = ia < ib ? [ia, ib] : [ib, ia];
    if (hi - lo === 1 || (lo === 0 && hi === poly.length - 1)) return [poly];
    return [poly.slice(lo, hi + 1), [...poly.slice(hi), ...poly.slice(0, lo + 1)]];
  }
  if (ia >= 0 || ib >= 0) {
    const interior = cut.vertexAt(ia >= 0 ? chord.b : chord.a);
    return fanAround(cut, poly, interior);
  }
  // Both interior: fan around the first endpoint, then the chord is a
  // boundary-to-interior split of the one fan triangle holding the
  // second endpoint.
  const centre = cut.vertexAt(chord.a);
  return fanAround(cut, poly, centre).flatMap((triangle) => {
    const located = locateOnBoundary(cut, triangle, chord.b);
    if (located.index >= 0) return splitPolygon(cut, located.polygon, chord);
    // Inside test in the triangle plane via barycentric signs.
    const [p0, p1, p2] = triangle.map((index) => cut.vertices[index] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    const normal = cross(sub(p1, p0), sub(p2, p0));
    const signs = [p0, p1, p2].map((corner, i) => {
      const next = [p0, p1, p2][(i + 1) % 3] as Vec3;
      return dot(cross(sub(next, corner), sub(chord.b, corner)), normal);
    });
    const inside = signs.every((s) => s >= -EPS) || signs.every((s) => s <= EPS);
    return inside ? splitPolygon(cut, triangle, chord) : [triangle];
  });
}

/** Apply every chord to a face, clipping each chord against the
 * current sub-polygons so crossing cuts subdivide cleanly. */
function splitFace(cut: CutMesh, face: number[], chords: Chord[]): number[][] {
  let polygons = [face];
  for (const chord of chords) {
    // Project onto the face plane's dominant axes for clipping.
    const normal = faceNormal({ vertices: cut.vertices, faces: [face] }, face);
    const drop = [Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])].indexOf(
      Math.max(Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])),
    );
    const axes = [0, 1, 2].filter((axis) => axis !== drop) as [number, number];
    const project = (p: Vec3): Vec2 => [p[axes[0]] as number, p[axes[1]] as number];
    let remaining: Chord[] = [chord];
    for (let guard = 0; guard < 64 && remaining.length > 0; guard++) {
      const nextRemaining: Chord[] = [];
      let progressed = false;
      for (const piece of remaining) {
        let consumed = false;
        for (let i = 0; i < polygons.length && !consumed; i++) {
          const polygon = polygons[i] as number[];
          const projected = polygon.map((index) => project(cut.vertices[index] as Vec3));
          const intervals = segmentPolygonIntervals(project(piece.a), project(piece.b), projected);
          for (const [t0, t1] of intervals) {
            const subChord: Chord = {
              a: add(piece.a, scale(sub(piece.b, piece.a), t0)),
              b: add(piece.a, scale(sub(piece.b, piece.a), t1)),
            };
            if (length(sub(subChord.a, subChord.b)) < TOL) continue;
            const split = splitPolygon(cut, polygon, subChord);
            const isExistingEdge =
              split.length === 1 && split[0]?.length === polygon.length;
            if (isExistingEdge) continue;
            polygons = [...polygons.slice(0, i), ...split, ...polygons.slice(i + 1)];
            // Whatever lies outside this polygon still needs cutting.
            if (t0 > EPS)
              nextRemaining.push({
                a: piece.a,
                b: add(piece.a, scale(sub(piece.b, piece.a), t0)),
              });
            if (t1 < 1 - EPS)
              nextRemaining.push({
                a: add(piece.a, scale(sub(piece.b, piece.a), t1)),
                b: piece.b,
              });
            consumed = true;
            progressed = true;
            break;
          }
        }
        if (!consumed) {
          // No polygon interior contains it: it runs along existing
          // edges or outside the face. Nothing left to cut.
        }
      }
      remaining = nextRemaining;
      if (!progressed) break;
    }
  }
  return polygons;
}

export function knifeCut(mesh: BlenderMesh, options: KnifeOptions): BlenderMesh {
  const raw = options.points.filter(
    (point, i) => i === 0 || length(sub(point, options.points[i - 1] as Vec3)) > TOL,
  );
  if (raw.length < 2) throw new Error('Knife needs at least two distinct points');
  if (raw.some((point) => point.some((component) => !Number.isFinite(component))))
    throw new Error('Knife points must be finite');
  let direction: Vec3;
  if (options.viewDirection && length(options.viewDirection) > EPS) {
    direction = normalize(options.viewDirection);
  } else {
    // Face nearest the first click defines the view: looking along
    // its inward normal.
    let bestFace = mesh.faces[0] as number[];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const face of mesh.faces) {
      const centroid = scale(
        face.reduce<Vec3>((sum, index) => add(sum, mesh.vertices[index] as Vec3), [0, 0, 0]),
        1 / face.length,
      );
      const distance = length(sub(raw[0] as Vec3, centroid));
      if (distance < bestDistance) {
        bestDistance = distance;
        bestFace = face;
      }
    }
    direction = scale(faceNormal(mesh, bestFace), -1);
  }
  const points = constrainPoints(snapPoints(mesh, raw, options), direction, options);
  const chordsByFace = mesh.faces.map((_, faceIndex) =>
    faceChords(mesh, faceIndex, points, direction, !!options.cutThrough),
  );
  if (chordsByFace.every((chords) => chords.length === 0))
    throw new Error('Knife path does not intersect the mesh');

  const cut = new CutMesh(mesh);
  // Insert chord endpoints that land on original edges into every
  // face sharing the edge first, so neighbours stay watertight.
  const edgePoints = new Map<string, Vec3[]>();
  for (const chords of chordsByFace) {
    for (const chord of chords) {
      for (const point of [chord.a, chord.b]) {
        for (const [a, b] of meshEdges(mesh)) {
          const start = mesh.vertices[a] as Vec3;
          const edge = sub(mesh.vertices[b] as Vec3, start);
          const edgeLength = length(edge);
          if (edgeLength < EPS) continue;
          const t = dot(sub(point, start), edge) / (edgeLength * edgeLength);
          if (t <= EPS || t >= 1 - EPS) continue;
          if (length(sub(point, add(start, scale(edge, t)))) >= TOL) continue;
          const key = `${a}-${b}`;
          const list = edgePoints.get(key) ?? [];
          if (!list.some((other) => length(sub(other, point)) < TOL)) list.push(point);
          edgePoints.set(key, list);
        }
      }
    }
  }
  const initialFaces = mesh.faces.map((face) => {
    const expanded: number[] = [];
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      expanded.push(a);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      const onEdge = [...(edgePoints.get(key) ?? [])].sort((p, q) => {
        const start = mesh.vertices[a] as Vec3;
        return length(sub(p, start)) - length(sub(q, start));
      });
      for (const point of onEdge) expanded.push(cut.vertexAt(point));
    }
    return expanded;
  });

  const faces: number[][] = [];
  let cutCount = 0;
  initialFaces.forEach((face, faceIndex) => {
    const chords = chordsByFace[faceIndex] as Chord[];
    const split = chords.length > 0 ? splitFace(cut, face, chords) : [face];
    if (split.length > 1) cutCount++;
    faces.push(...split);
  });
  if (cutCount === 0) throw new Error('Knife path runs along existing edges; nothing to cut');
  return {
    vertices: cut.vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
