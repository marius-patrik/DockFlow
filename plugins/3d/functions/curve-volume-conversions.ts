import type { BlenderMesh, Vec3 } from './scene-types';

/**
 * Geometry Nodes curve/volume conversion nodes (Blender parity §9,
 * PLAN row 66, second slice): Fill Curve, Curve to Mesh, Set Curve
 * Normal, Mesh to Volume and Volume to Mesh — the conversions the
 * curve/volume primitive+operation engine (curve-volume-nodes.ts)
 * explicitly left for this slice.
 *
 * Inputs are structural: an evaluated spline is points with per-point
 * radius/tilt and a cyclic flag, a volume is one dense float grid.
 * Values produced by curve-volume-nodes.ts satisfy these shapes
 * directly, so the node-graph evaluator can pass them through without
 * conversion. This module owns the semantics: deterministic, capped,
 * fail-closed with named issues — degenerate input is refused by
 * name, never silently coerced.
 *
 * Remains: wiring into the geometry-nodes catalogue/evaluator, Curve
 * to Grease Pencil, Curve of Point, Volume to Mesh adaptivity (this
 * slice polygonises the exact cell surface) and Mesh to Volume
 * exterior-band/signed-distance smoothing beyond the linear interior
 * band falloff implemented here.
 */

export const MAX_CONVERSION_POINTS = 100_000;
export const MAX_CONVERSION_GRID_CELLS = 262_144;
export const MAX_CONVERSION_MESH_VERTICES = 2_000_000;
export const MAX_CONVERSION_RAY_WORK = 64_000_000;

export interface ConversionIssue {
  code:
    | 'empty-curve'
    | 'curve-not-cyclic'
    | 'non-finite-point'
    | 'attribute-length-mismatch'
    | 'negative-radius'
    | 'too-many-points'
    | 'fill-failed'
    | 'profile-invalid'
    | 'mesh-empty'
    | 'mesh-not-closed'
    | 'mesh-degenerate-face'
    | 'mesh-index-out-of-range'
    | 'grid-invalid'
    | 'grid-too-large'
    | 'voxel-size-invalid'
    | 'parameter-invalid'
    | 'work-too-large';
  message: string;
}

export type ConversionResult<T> =
  { ok: true; issues: []; value: T } | { ok: false; issues: ConversionIssue[]; value: undefined };

const ok = <T>(value: T): ConversionResult<T> => ({ ok: true, issues: [], value });
const fail = <T>(code: ConversionIssue['code'], message: string): ConversionResult<T> => ({
  ok: false,
  issues: [{ code, message }],
  value: undefined,
});

/** Evaluated curve spline: sampled points with per-point radius/tilt. */
export interface EvaluatedCurve {
  points: Vec3[];
  radius: number[];
  tilt: number[];
  cyclic: boolean;
}

/** Dense float grid (one named volume grid) in world space. */
export interface EvaluatedGrid {
  name: string;
  resolution: [number, number, number];
  /** World position of the grid's minimum corner. */
  min: Vec3;
  voxelSize: number;
  background: number;
  /** Row-major values: (z * resY + y) * resX + x, cell-centred. */
  values: number[];
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-12 ? scale(a, 1 / len) : [0, 0, 0];
};
const finiteVec = (v: Vec3): boolean => v.every((c) => Number.isFinite(c));

function validateCurve(curve: EvaluatedCurve): ConversionIssue | undefined {
  if (curve.points.length === 0) return { code: 'empty-curve', message: 'Curve has no points.' };
  if (curve.points.length > MAX_CONVERSION_POINTS)
    return {
      code: 'too-many-points',
      message: `Curve has ${curve.points.length} points, cap is ${MAX_CONVERSION_POINTS}.`,
    };
  if (curve.radius.length !== curve.points.length || curve.tilt.length !== curve.points.length)
    return {
      code: 'attribute-length-mismatch',
      message: 'Radius/tilt must carry one value per point.',
    };
  for (let i = 0; i < curve.points.length; i++) {
    if (!finiteVec(curve.points[i] as Vec3))
      return { code: 'non-finite-point', message: `Point ${i} is not finite.` };
    const radius = curve.radius[i] as number;
    if (!Number.isFinite(radius) || radius < 0)
      return { code: 'negative-radius', message: `Radius ${i} must be finite and >= 0.` };
    if (!Number.isFinite(curve.tilt[i] as number))
      return { code: 'non-finite-point', message: `Tilt ${i} is not finite.` };
  }
  return undefined;
}

function validateGrid(grid: EvaluatedGrid): ConversionIssue | undefined {
  const [rx, ry, rz] = grid.resolution;
  if (
    ![rx, ry, rz].every((r) => Number.isInteger(r) && r >= 1) ||
    !finiteVec(grid.min) ||
    !Number.isFinite(grid.background)
  )
    return { code: 'grid-invalid', message: 'Grid resolution, min and background must be valid.' };
  if (!Number.isFinite(grid.voxelSize) || grid.voxelSize <= 0)
    return { code: 'voxel-size-invalid', message: 'Voxel size must be finite and > 0.' };
  const cells = rx * ry * rz;
  if (cells > MAX_CONVERSION_GRID_CELLS)
    return {
      code: 'grid-too-large',
      message: `Grid has ${cells} cells, cap is ${MAX_CONVERSION_GRID_CELLS}.`,
    };
  if (grid.values.length !== cells)
    return {
      code: 'grid-invalid',
      message: `Grid carries ${grid.values.length} values for ${cells} cells.`,
    };
  if (grid.values.some((v) => !Number.isFinite(v)))
    return { code: 'grid-invalid', message: 'Grid values must all be finite.' };
  return undefined;
}

/** Per-point tangents: central differences, wrapping on cyclic splines. */
function tangentsOf(curve: EvaluatedCurve): Vec3[] {
  const points = curve.points;
  const count = points.length;
  const tangents: Vec3[] = [];
  let previous: Vec3 = [1, 0, 0];
  for (let i = 0; i < count; i++) {
    const prev = curve.cyclic
      ? (points[(i - 1 + count) % count] as Vec3)
      : (points[Math.max(0, i - 1)] as Vec3);
    const next = curve.cyclic
      ? (points[(i + 1) % count] as Vec3)
      : (points[Math.min(count - 1, i + 1)] as Vec3);
    const tangent = normalize(sub(next, prev));
    const resolved = length(tangent) > 0 ? tangent : previous;
    tangents.push(resolved);
    previous = resolved;
  }
  return tangents;
}

export type CurveNormalMode = 'minimum' | 'zUp';

/**
 * Set Curve Normal node: one unit normal per point, perpendicular to
 * the tangent and rotated by the point tilt. `minimum` parallel-
 * transports the normal along the spline (minimum twist); `zUp`
 * derives it from the world Z axis at every point.
 */
export function setCurveNormal(
  curve: EvaluatedCurve,
  mode: CurveNormalMode = 'minimum',
): ConversionResult<Vec3[]> {
  const issue = validateCurve(curve);
  if (issue) return fail(issue.code, issue.message);
  const tangents = tangentsOf(curve);
  const normals: Vec3[] = [];
  // Seed: the world axis least aligned with the first tangent.
  const first = tangents[0] as Vec3;
  const axes: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const seed = axes.reduce((best, axis) =>
    Math.abs(dot(axis, first)) < Math.abs(dot(best, first)) ? axis : best,
  );
  let normal = normalize(sub(seed, scale(first, dot(seed, first))));
  let previousTangent = first;
  for (let i = 0; i < tangents.length; i++) {
    const tangent = tangents[i] as Vec3;
    if (mode === 'zUp') {
      const derived = normalize(cross([0, 0, 1], tangent));
      normal = length(derived) > 0 ? derived : [1, 0, 0];
    } else {
      // Rotate the previous normal by the tangent change (Rodrigues).
      const axis = cross(previousTangent, tangent);
      const axisLength = length(axis);
      if (axisLength > 1e-12) {
        const angle = Math.atan2(axisLength, dot(previousTangent, tangent));
        const k = scale(axis, 1 / axisLength);
        normal = normalize(
          add(
            add(scale(normal, Math.cos(angle)), scale(cross(k, normal), Math.sin(angle))),
            scale(k, dot(k, normal) * (1 - Math.cos(angle))),
          ),
        );
      }
      normal = normalize(sub(normal, scale(tangent, dot(normal, tangent))));
      if (length(normal) === 0) normal = normalize(cross(tangent, [0, 0, 1]));
      if (length(normal) === 0) normal = [1, 0, 0];
    }
    const tilt = curve.tilt[i] as number;
    const tilted =
      tilt === 0
        ? normal
        : normalize(
            add(scale(normal, Math.cos(tilt)), scale(cross(tangent, normal), Math.sin(tilt))),
          );
    normals.push(tilted);
    previousTangent = tangent;
  }
  return ok(normals);
}

/**
 * Ear-clipping triangulation of a simple polygon projected on its
 * dominant plane (Newell normal). Returns index triples into the
 * polygon, or undefined when the polygon is degenerate or
 * self-intersecting (triangle area sum disagrees with polygon area).
 */
function triangulatePolygon(polygon: Vec3[]): Array<[number, number, number]> | undefined {
  if (polygon.length < 3) return undefined;
  let normal: Vec3 = [0, 0, 0];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Vec3;
    normal = [
      normal[0] + (p[1] - q[1]) * (p[2] + q[2]),
      normal[1] + (p[2] - q[2]) * (p[0] + q[0]),
      normal[2] + (p[0] - q[0]) * (p[1] + q[1]),
    ];
  });
  const drop = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const axes = [0, 1, 2].filter((axis) => axis !== drop) as [number, number];
  const flat = polygon.map((p) => [p[axes[0]] as number, p[axes[1]] as number] as [number, number]);
  const cross2 = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const signedArea =
    flat.reduce((sum, p, i) => {
      const q = flat[(i + 1) % flat.length] as [number, number];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2;
  if (Math.abs(signedArea) < 1e-15) return undefined;
  const order = flat.map((_, i) => i);
  if (signedArea < 0) order.reverse();
  // Boundary-inclusive: a reflex vertex lying exactly on the ear's
  // diagonal still blocks the ear, or the fill covers the notch.
  const inside = (
    p: [number, number],
    a: [number, number],
    b: [number, number],
    c: [number, number],
  ) => cross2(a, b, p) >= -1e-12 && cross2(b, c, p) >= -1e-12 && cross2(c, a, p) >= -1e-12;
  const triangles: Array<[number, number, number]> = [];
  let guard = order.length * order.length + 10;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const prev = order[(i - 1 + order.length) % order.length] as number;
      const current = order[i] as number;
      const next = order[(i + 1) % order.length] as number;
      const a = flat[prev] as [number, number];
      const b = flat[current] as [number, number];
      const c = flat[next] as [number, number];
      if (cross2(a, b, c) <= 1e-12) continue;
      const blocked = order.some(
        (index) =>
          index !== prev &&
          index !== current &&
          index !== next &&
          inside(flat[index] as [number, number], a, b, c),
      );
      if (blocked) continue;
      triangles.push([prev, current, next]);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) return undefined;
  }
  if (order.length !== 3) return undefined;
  triangles.push([order[0] as number, order[1] as number, order[2] as number]);
  const oriented =
    signedArea < 0
      ? triangles.map(([a, b, c]) => [a, c, b] as [number, number, number])
      : triangles;
  // Self-intersecting polygons triangulate to the wrong total area.
  const triangleArea = oriented.reduce(
    (sum, [a, b, c]) =>
      sum +
      cross2(
        flat[a] as [number, number],
        flat[b] as [number, number],
        flat[c] as [number, number],
      ) /
        2,
    0,
  );
  if (Math.abs(triangleArea - signedArea) > 1e-9 + 1e-6 * Math.abs(signedArea)) return undefined;
  return oriented;
}

/** Drop consecutive duplicate points (and a closing duplicate). */
function dedupePoints(points: Vec3[]): Vec3[] {
  const deduped: Vec3[] = [];
  for (const point of points) {
    const last = deduped[deduped.length - 1];
    if (!last || length(sub(point, last)) > 1e-12) deduped.push([...point] as Vec3);
  }
  if (
    deduped.length > 1 &&
    length(sub(deduped[0] as Vec3, deduped[deduped.length - 1] as Vec3)) <= 1e-12
  )
    deduped.pop();
  return deduped;
}

export type FillCurveMode = 'triangles' | 'ngons';

/**
 * Fill Curve node: a cyclic spline becomes a filled planar mesh.
 * `triangles` ear-clips (concave outlines fill exactly); `ngons`
 * emits one face with every outline vertex. Open splines and
 * self-intersecting outlines refuse by name.
 */
export function fillCurve(
  curve: EvaluatedCurve,
  mode: FillCurveMode = 'triangles',
): ConversionResult<BlenderMesh> {
  const issue = validateCurve(curve);
  if (issue) return fail(issue.code, issue.message);
  if (!curve.cyclic) return fail('curve-not-cyclic', 'Fill Curve needs a cyclic spline to fill.');
  const polygon = dedupePoints(curve.points);
  if (polygon.length < 3)
    return fail('fill-failed', 'Fill Curve needs at least three distinct points.');
  if (mode === 'ngons') return ok({ vertices: polygon, faces: [polygon.map((_, i) => i)] });
  const triangles = triangulatePolygon(polygon);
  if (!triangles)
    return fail('fill-failed', 'Outline is degenerate or self-intersecting and cannot fill.');
  return ok({ vertices: polygon, faces: triangles.map(([a, b, c]) => [a, b, c]) });
}

export interface CurveToMeshOptions {
  /** Profile spline; its point x/y are normal/binormal offsets. */
  profile?: EvaluatedCurve | undefined;
  /** Cap the ends when the profile is cyclic and the curve is open. */
  fillCaps?: boolean | undefined;
  normalMode?: CurveNormalMode | undefined;
}

/**
 * Curve to Mesh node: sweep the profile spline along the curve,
 * scaled by each point's radius and rotated by its tilt. Without a
 * profile the curve becomes a vertex-only mesh (Blender's edge-only
 * result; BlenderMesh carries no edge list). A cyclic profile wraps
 * into a tube; an open profile sweeps a ribbon.
 */
export function curveToMesh(
  curve: EvaluatedCurve,
  options: CurveToMeshOptions = {},
): ConversionResult<BlenderMesh> {
  const issue = validateCurve(curve);
  if (issue) return fail(issue.code, issue.message);
  const profile = options.profile;
  if (!profile) return ok({ vertices: curve.points.map((p) => [...p] as Vec3), faces: [] });
  const profileIssue = validateCurve(profile);
  if (profileIssue) return fail(profileIssue.code, profileIssue.message);
  const profilePoints = profile.cyclic ? dedupePoints(profile.points) : profile.points;
  if (profilePoints.length < 2 || (profile.cyclic && profilePoints.length < 3))
    return fail('profile-invalid', 'Profile needs two points, three when cyclic.');
  const ringCount = curve.points.length;
  const profileCount = profilePoints.length;
  if (ringCount * profileCount > MAX_CONVERSION_MESH_VERTICES)
    return fail(
      'too-many-points',
      `Sweep would have ${ringCount * profileCount} vertices, cap is ${MAX_CONVERSION_MESH_VERTICES}.`,
    );
  const normalsResult = setCurveNormal(curve, options.normalMode ?? 'minimum');
  if (!normalsResult.ok)
    return fail(normalsResult.issues[0]?.code ?? 'empty-curve', 'Normal computation failed.');
  const normals = normalsResult.value;
  const tangents = tangentsOf(curve);
  const vertices: Vec3[] = [];
  for (let i = 0; i < ringCount; i++) {
    const centre = curve.points[i] as Vec3;
    const normal = normals[i] as Vec3;
    const binormal = normalize(cross(tangents[i] as Vec3, normal));
    const radius = curve.radius[i] as number;
    for (const offset of profilePoints)
      vertices.push(
        add(centre, add(scale(normal, offset[0] * radius), scale(binormal, offset[1] * radius))),
      );
  }
  const faces: number[][] = [];
  const spans = curve.cyclic ? ringCount : ringCount - 1;
  const profileSpans = profile.cyclic ? profileCount : profileCount - 1;
  for (let i = 0; i < spans; i++) {
    const a = i * profileCount;
    const b = ((i + 1) % ringCount) * profileCount;
    for (let j = 0; j < profileSpans; j++) {
      const jNext = (j + 1) % profileCount;
      faces.push([a + j, a + jNext, b + jNext, b + j]);
    }
  }
  if ((options.fillCaps ?? true) && profile.cyclic && !curve.cyclic) {
    const capTriangles = triangulatePolygon(profilePoints.map((p) => [p[0], p[1], 0] as Vec3));
    if (!capTriangles)
      return fail(
        'profile-invalid',
        'Cyclic profile outline cannot cap: degenerate or self-intersecting.',
      );
    const lastRing = (ringCount - 1) * profileCount;
    for (const [a, b, c] of capTriangles) {
      faces.push([a, c, b]);
      faces.push([lastRing + a, lastRing + b, lastRing + c]);
    }
  }
  return ok({ vertices, faces, shadeSmooth: true });
}

type Triangle = [Vec3, Vec3, Vec3];

function meshTriangles(mesh: BlenderMesh): ConversionResult<Triangle[]> {
  if (mesh.vertices.length === 0 || mesh.faces.length === 0)
    return fail('mesh-empty', 'Mesh has no vertices or faces.');
  for (let i = 0; i < mesh.vertices.length; i++)
    if (!finiteVec(mesh.vertices[i] as Vec3))
      return fail('non-finite-point', `Vertex ${i} is not finite.`);
  const edgeUse = new Map<string, number>();
  const triangles: Triangle[] = [];
  for (const face of mesh.faces) {
    if (face.length < 3)
      return fail('mesh-degenerate-face', 'Every face needs at least three vertices.');
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      if (
        !Number.isInteger(a) ||
        a < 0 ||
        a >= mesh.vertices.length ||
        !Number.isInteger(b) ||
        b < 0 ||
        b >= mesh.vertices.length
      )
        return fail('mesh-index-out-of-range', 'Face index is outside the vertex list.');
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
    for (let i = 1; i + 1 < face.length; i++) {
      const triangle: Triangle = [
        mesh.vertices[face[0] as number] as Vec3,
        mesh.vertices[face[i] as number] as Vec3,
        mesh.vertices[face[i + 1] as number] as Vec3,
      ];
      if (length(cross(sub(triangle[1], triangle[0]), sub(triangle[2], triangle[0]))) <= 1e-15)
        return fail('mesh-degenerate-face', 'Mesh carries a zero-area face.');
      triangles.push(triangle);
    }
  }
  for (const count of edgeUse.values())
    if (count !== 2) return fail('mesh-not-closed', 'Mesh to Volume needs a closed manifold mesh.');
  return ok(triangles);
}

/** Ray/triangle intersection distance along `direction`, or undefined. */
function rayHit(origin: Vec3, direction: Vec3, triangle: Triangle): number | undefined {
  const [a, b, c] = triangle;
  const edge1 = sub(b, a);
  const edge2 = sub(c, a);
  const p = cross(direction, edge2);
  const determinant = dot(edge1, p);
  if (Math.abs(determinant) < 1e-15) return undefined;
  const inverse = 1 / determinant;
  const fromA = sub(origin, a);
  const u = dot(fromA, p) * inverse;
  if (u < 0 || u > 1) return undefined;
  const q = cross(fromA, edge1);
  const v = dot(direction, q) * inverse;
  if (v < 0 || u + v > 1) return undefined;
  const t = dot(edge2, q) * inverse;
  return t > 1e-9 ? t : undefined;
}

/** Distance from a point to the closest point on a triangle. */
function pointTriangleDistance(point: Vec3, triangle: Triangle): number {
  const [a, b, c] = triangle;
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(point, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return length(ap);
  const bp = sub(point, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return length(bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3);
    return length(sub(point, add(a, scale(ab, t))));
  }
  const cp = sub(point, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return length(cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6);
    return length(sub(point, add(a, scale(ac, t))));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return length(sub(point, add(b, scale(sub(c, b), t))));
  }
  const denominator = 1 / (va + vb + vc);
  const closest = add(a, add(scale(ab, vb * denominator), scale(ac, vc * denominator)));
  return length(sub(point, closest));
}

export interface MeshToVolumeOptions {
  voxelSize: number;
  density?: number | undefined;
  /**
   * Width outside the surface over which density falls linearly to
   * zero (Blender's interior band, applied as a surface band here).
   */
  interiorBandWidth?: number | undefined;
  name?: string | undefined;
}

/** Padded axis-aligned bounds of a mesh. */
function paddedBounds(mesh: BlenderMesh, pad: number): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
      max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
    }
  for (let axis = 0; axis < 3; axis++) {
    min[axis] = (min[axis] as number) - pad;
    max[axis] = (max[axis] as number) + pad;
  }
  return { min, max };
}

const RAY_DIRECTION = normalize([1, 0.3713906763541037, 0.529919264233205]);

/** Density at one cell centre: inside by ray parity, band falloff outside. */
function densityAt(centre: Vec3, triangles: Triangle[], density: number, band: number): number {
  let crossings = 0;
  for (const triangle of triangles)
    if (rayHit(centre, RAY_DIRECTION, triangle) !== undefined) crossings++;
  if (crossings % 2 === 1) return density;
  if (band <= 0) return 0;
  let nearest = Infinity;
  for (const triangle of triangles)
    nearest = Math.min(nearest, pointTriangleDistance(centre, triangle));
  return nearest < band ? density * (1 - nearest / band) : 0;
}

/**
 * Mesh to Volume node: voxelise a closed manifold mesh into a
 * density grid. Cell centres inside the mesh (ray-parity test along
 * a fixed generic direction, so axis-aligned faces never alias)
 * carry `density`; centres outside within `interiorBandWidth` of the
 * surface fall off linearly. Open or degenerate meshes refuse.
 */
export function meshToVolume(
  mesh: BlenderMesh,
  options: MeshToVolumeOptions,
): ConversionResult<EvaluatedGrid> {
  if (!Number.isFinite(options.voxelSize) || options.voxelSize <= 0)
    return fail('voxel-size-invalid', 'Voxel size must be finite and > 0.');
  const density = options.density ?? 1;
  const band = options.interiorBandWidth ?? 0;
  if (!Number.isFinite(density) || !Number.isFinite(band) || band < 0)
    return fail('parameter-invalid', 'Density must be finite and band width finite and >= 0.');
  const trianglesResult = meshTriangles(mesh);
  if (!trianglesResult.ok)
    return fail(
      trianglesResult.issues[0]?.code ?? 'mesh-empty',
      trianglesResult.issues[0]?.message ?? 'Mesh is invalid.',
    );
  const triangles = trianglesResult.value;
  const voxelSize = options.voxelSize;
  const { min, max } = paddedBounds(mesh, band + voxelSize);
  const resolution = min.map((c, axis) =>
    Math.max(1, Math.ceil(((max[axis] as number) - c) / voxelSize)),
  ) as [number, number, number];
  const cells = resolution[0] * resolution[1] * resolution[2];
  if (cells > MAX_CONVERSION_GRID_CELLS)
    return fail(
      'grid-too-large',
      `Grid would have ${cells} cells, cap is ${MAX_CONVERSION_GRID_CELLS}.`,
    );
  if (cells * triangles.length > MAX_CONVERSION_RAY_WORK)
    return fail(
      'work-too-large',
      `Voxelising ${cells} cells against ${triangles.length} triangles exceeds the work cap.`,
    );
  const values = new Array<number>(cells).fill(0);
  for (let z = 0; z < resolution[2]; z++)
    for (let y = 0; y < resolution[1]; y++)
      for (let x = 0; x < resolution[0]; x++) {
        const centre: Vec3 = [
          min[0] + (x + 0.5) * voxelSize,
          min[1] + (y + 0.5) * voxelSize,
          min[2] + (z + 0.5) * voxelSize,
        ];
        values[(z * resolution[1] + y) * resolution[0] + x] = densityAt(
          centre,
          triangles,
          density,
          band,
        );
      }
  return ok({
    name: options.name ?? 'density',
    resolution,
    min,
    voxelSize,
    background: 0,
    values,
  });
}

/**
 * Volume to Mesh node: polygonise the exact surface of the cells at
 * or above `threshold` — one quad per exposed cell face, vertices
 * welded on the voxel lattice, winding outward. The enclosed volume
 * is exactly the selected cell count times the voxel volume. An
 * empty selection is an empty mesh.
 */
export function volumeToMesh(grid: EvaluatedGrid, threshold = 0.5): ConversionResult<BlenderMesh> {
  const issue = validateGrid(grid);
  if (issue) return fail(issue.code, issue.message);
  if (!Number.isFinite(threshold)) return fail('parameter-invalid', 'Threshold must be finite.');
  const [rx, ry, rz] = grid.resolution;
  const selected = (x: number, y: number, z: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    z >= 0 &&
    x < rx &&
    y < ry &&
    z < rz &&
    (grid.values[(z * ry + y) * rx + x] as number) >= threshold;
  // Outward-wound unit-cube face corners per direction.
  const directions: Array<{
    step: [number, number, number];
    corners: Array<[number, number, number]>;
  }> = [
    {
      step: [1, 0, 0],
      corners: [
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
        [1, 0, 1],
      ],
    },
    {
      step: [-1, 0, 0],
      corners: [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
      ],
    },
    {
      step: [0, 1, 0],
      corners: [
        [0, 1, 0],
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
      ],
    },
    {
      step: [0, -1, 0],
      corners: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 0, 1],
        [0, 0, 1],
      ],
    },
    {
      step: [0, 0, 1],
      corners: [
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
      ],
    },
    {
      step: [0, 0, -1],
      corners: [
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [1, 0, 0],
      ],
    },
  ];
  const vertices: Vec3[] = [];
  const vertexIndex = new Map<string, number>();
  const latticeVertex = (x: number, y: number, z: number): number => {
    const key = `${x},${y},${z}`;
    let index = vertexIndex.get(key);
    if (index === undefined) {
      index = vertices.length;
      vertexIndex.set(key, index);
      vertices.push([
        grid.min[0] + x * grid.voxelSize,
        grid.min[1] + y * grid.voxelSize,
        grid.min[2] + z * grid.voxelSize,
      ]);
    }
    return index;
  };
  const faces: number[][] = [];
  for (let z = 0; z < rz; z++)
    for (let y = 0; y < ry; y++)
      for (let x = 0; x < rx; x++) {
        if (!selected(x, y, z)) continue;
        for (const { step, corners } of directions) {
          if (selected(x + step[0], y + step[1], z + step[2])) continue;
          faces.push(corners.map(([cx, cy, cz]) => latticeVertex(x + cx, y + cy, z + cz)));
        }
      }
  if (vertices.length > MAX_CONVERSION_MESH_VERTICES)
    return fail(
      'grid-too-large',
      `Surface would have ${vertices.length} vertices, cap is ${MAX_CONVERSION_MESH_VERTICES}.`,
    );
  return ok({ vertices, faces });
}
