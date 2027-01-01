import { bsplineBasis, bsplineKnots } from './evaluate-curve';
import type { BlenderMesh, BlenderSurface, BlenderSurfacePoint, Vec3 } from './scene-types';

/** NURBS surface evaluation (slice 10, .agents/requirements/blender-editor.md
 * §5): tensor-product rational B-spline over a control net, sampled
 * into a quad grid mesh. Pure and deterministic; the server is
 * authoritative and the viewport echoes the same evaluation. */

export type SurfacePreset = 'patch' | 'cylinder' | 'sphere' | 'torus';

let surfaceIdCounter = 0;
function nextSurfaceId(): string {
  surfaceIdCounter += 1;
  return `spoint-${surfaceIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

const point = (co: Vec3, weight = 1): BlenderSurfacePoint => ({ id: nextSurfaceId(), co, weight });

/** Rational quadratic circle section: 8 control points around a
 * circle, alternating weights 1 and √2/2 (Blender's NURBS circle).
 * Radii scale by 1.043: a periodic B-spline does not interpolate its
 * control points, and the factor makes the evaluated radius match
 * the nominal radius (verified in the unit tests). */
function circleSection(radius: number, y: number): BlenderSurfacePoint[] {
  const points: BlenderSurfacePoint[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const corner = i % 2 === 1;
    const r = (corner ? radius / Math.cos(Math.PI / 8) : radius) * 1.043;
    points.push(point([Math.cos(angle) * r, y, Math.sin(angle) * r], corner ? Math.SQRT1_2 : 1));
  }
  return points;
}

export function defaultSurface(preset: SurfacePreset): BlenderSurface {
  const base: BlenderSurface = {
    points: [],
    pointsU: 4,
    pointsV: 4,
    orderU: 4,
    orderV: 4,
    cyclicU: false,
    cyclicV: false,
    endpointU: true,
    endpointV: true,
    resolutionU: 6,
    resolutionV: 6,
  };
  switch (preset) {
    case 'patch': {
      // 4x4 patch in the XZ plane, centre points raised (Blender's
      // NURBS patch is flat; the raise shows the surface at once).
      for (let v = 0; v < 4; v++) {
        for (let u = 0; u < 4; u++) {
          const centre = (u === 1 || u === 2) && (v === 1 || v === 2);
          base.points.push(point([u - 1.5, centre ? 0.5 : 0, v - 1.5]));
        }
      }
      return base;
    }
    case 'cylinder':
      base.points = [...circleSection(1, -1), ...circleSection(1, 1)];
      base.pointsU = 8;
      base.pointsV = 2;
      base.orderU = 3;
      base.orderV = 2;
      base.cyclicU = true;
      base.endpointU = false;
      return base;
    case 'sphere': {
      // Lathe of circle sections; poles collapse to points (radius 0
      // rows), V endpoint-interpolated so the poles close.
      const rows: Array<[number, number, number]> = [
        [0, -1, 1],
        [1.167, -1, Math.SQRT1_2],
        [1.167, 0, 1],
        [1.167, 1, Math.SQRT1_2],
        [0, 1, 1],
      ];
      base.points = rows.flatMap(([radius, y, w]) =>
        circleSection(radius, y).map((cp) => ({ ...cp, weight: cp.weight * w })),
      );
      base.pointsU = 8;
      base.pointsV = rows.length;
      base.orderU = 3;
      base.orderV = 5;
      base.cyclicU = true;
      base.endpointU = false;
      return base;
    }
    case 'torus': {
      // Both directions cyclic: U around the ring, V around the tube.
      const ring = 1.2 * 1.064;
      const tube = 0.45 * 1.064;
      for (let v = 0; v < 8; v++) {
        const phi = (v / 8) * Math.PI * 2;
        const vCorner = v % 2 === 1;
        const tubeR = vCorner ? tube / Math.cos(Math.PI / 8) : tube;
        for (let u = 0; u < 8; u++) {
          const theta = (u / 8) * Math.PI * 2;
          const uCorner = u % 2 === 1;
          const ringR = (uCorner ? ring / Math.cos(Math.PI / 8) : ring) + Math.cos(phi) * tubeR;
          base.points.push(
            point(
              [Math.cos(theta) * ringR, Math.sin(phi) * tubeR, Math.sin(theta) * ringR],
              (uCorner ? Math.SQRT1_2 : 1) * (vCorner ? Math.SQRT1_2 : 1),
            ),
          );
        }
      }
      base.pointsU = 8;
      base.pointsV = 8;
      base.orderU = 3;
      base.orderV = 3;
      base.cyclicU = true;
      base.cyclicV = true;
      base.endpointU = false;
      base.endpointV = false;
      return base;
    }
  }
}

interface Direction {
  degree: number;
  knots: number[];
  start: number;
  end: number;
  /** Control indices (wrapped when cyclic) in evaluation order. */
  control: number[];
  segments: number;
}

function direction(count: number, order: number, cyclic: boolean, endpoint: boolean): Direction {
  const degree = Math.max(1, Math.min(order - 1, count - 1));
  const control = Array.from({ length: cyclic ? count + degree : count }, (_, i) => i % count);
  const knots = bsplineKnots(control.length, degree, cyclic, endpoint);
  return {
    degree,
    knots,
    start: knots[degree] as number,
    end: knots[control.length] as number,
    control,
    segments: cyclic ? count : count - 1,
  };
}

/** Evaluate the surface at normalised parameters (0..1 per direction). */
export function evaluateSurfacePoint(surface: BlenderSurface, u: number, v: number): Vec3 {
  const du = direction(surface.pointsU, surface.orderU, surface.cyclicU, surface.endpointU);
  const dv = direction(surface.pointsV, surface.orderV, surface.cyclicV, surface.endpointV);
  const basisU = bsplineBasis(
    du.knots,
    du.degree,
    du.control.length,
    Math.min(du.start + (du.end - du.start) * u, du.end - 1e-9),
  );
  const basisV = bsplineBasis(
    dv.knots,
    dv.degree,
    dv.control.length,
    Math.min(dv.start + (dv.end - dv.start) * v, dv.end - 1e-9),
  );
  const co: Vec3 = [0, 0, 0];
  let weightSum = 0;
  dv.control.forEach((row, j) => {
    const bv = basisV[j] as number;
    if (bv === 0) return;
    du.control.forEach((col, i) => {
      const bu = basisU[i] as number;
      if (bu === 0) return;
      const cp = surface.points[row * surface.pointsU + col] as BlenderSurfacePoint;
      const w = bu * bv * Math.max(cp.weight, 1e-6);
      co[0] += cp.co[0] * w;
      co[1] += cp.co[1] * w;
      co[2] += cp.co[2] * w;
      weightSum += w;
    });
  });
  if (weightSum <= 1e-12) return (surface.points[0] as BlenderSurfacePoint).co;
  return [co[0] / weightSum, co[1] / weightSum, co[2] / weightSum];
}

/** Sample the surface into a quad grid mesh. Cyclic directions wrap
 * face indices (no duplicated seam vertices), so closed surfaces are
 * watertight grids. */
export function evaluateSurfaceMesh(surface: BlenderSurface): BlenderMesh | null {
  if (surface.pointsU < 2 || surface.pointsV < 2) return null;
  if (surface.points.length !== surface.pointsU * surface.pointsV) return null;
  const du = direction(surface.pointsU, surface.orderU, surface.cyclicU, surface.endpointU);
  const dv = direction(surface.pointsV, surface.orderV, surface.cyclicV, surface.endpointV);
  const stepsU = Math.max(1, du.segments * Math.max(1, surface.resolutionU));
  const stepsV = Math.max(1, dv.segments * Math.max(1, surface.resolutionV));
  const cols = surface.cyclicU ? stepsU : stepsU + 1;
  const rows = surface.cyclicV ? stepsV : stepsV + 1;
  const vertices: Vec3[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      vertices.push(evaluateSurfacePoint(surface, i / stepsU, j / stepsV));
    }
  }
  const faces: number[][] = [];
  for (let j = 0; j < stepsV; j++) {
    for (let i = 0; i < stepsU; i++) {
      const a = j * cols + i;
      const b = j * cols + ((i + 1) % cols);
      const c = ((j + 1) % rows) * cols + ((i + 1) % cols);
      const d = ((j + 1) % rows) * cols + i;
      if (a !== b && b !== c && c !== d && d !== a) faces.push([a, d, c, b]);
    }
  }
  return { vertices, faces, shadeSmooth: true };
}

export interface SurfaceStatistics {
  pointsU: number;
  pointsV: number;
  controlPoints: number;
  vertices: number;
  faces: number;
  area: number;
  bounds: { min: Vec3; max: Vec3 };
  closedU: boolean;
  closedV: boolean;
}

export function surfaceStatistics(surface: BlenderSurface): SurfaceStatistics {
  const mesh = evaluateSurfaceMesh(surface);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  if (mesh) {
    for (const vertex of mesh.vertices) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
        max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
      }
    }
    for (const face of mesh.faces) {
      // Quad area as two triangles.
      const [a, b, c, d] = face.map((index) => mesh.vertices[index] as Vec3) as [
        Vec3,
        Vec3,
        Vec3,
        Vec3,
      ];
      const tri = (p: Vec3, q: Vec3, r: Vec3) => {
        const ux = q[0] - p[0];
        const uy = q[1] - p[1];
        const uz = q[2] - p[2];
        const vx = r[0] - p[0];
        const vy = r[1] - p[1];
        const vz = r[2] - p[2];
        return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      };
      area += tri(a, b, c) + tri(a, c, d);
    }
  }
  return {
    pointsU: surface.pointsU,
    pointsV: surface.pointsV,
    controlPoints: surface.points.length,
    vertices: mesh?.vertices.length ?? 0,
    faces: mesh?.faces.length ?? 0,
    area,
    bounds: { min, max },
    closedU: surface.cyclicU,
    closedV: surface.cyclicV,
  };
}

export type SurfaceOperator =
  | { type: 'movePoint'; pointIndex: number; co: Vec3 }
  | { type: 'setWeight'; pointIndex: number; weight: number }
  | { type: 'switchDirection'; axis: 'u' | 'v' | 'both' }
  | { type: 'toggleCyclic'; axis: 'u' | 'v' }
  | { type: 'extrude'; axis: 'u' | 'v' }
  | { type: 'subdivide'; axis: 'u' | 'v' }
  | { type: 'deleteRow'; axis: 'u' | 'v'; index: number };

function grid(surface: BlenderSurface): BlenderSurfacePoint[][] {
  const rows: BlenderSurfacePoint[][] = [];
  for (let v = 0; v < surface.pointsV; v++) {
    rows.push(surface.points.slice(v * surface.pointsU, (v + 1) * surface.pointsU));
  }
  return rows;
}

function fromGrid(surface: BlenderSurface, rows: BlenderSurfacePoint[][]): BlenderSurface {
  return {
    ...surface,
    points: rows.flat(),
    pointsU: rows[0]?.length ?? 0,
    pointsV: rows.length,
  };
}

const midpoint = (a: BlenderSurfacePoint, b: BlenderSurfacePoint): BlenderSurfacePoint =>
  point(
    [(a.co[0] + b.co[0]) / 2, (a.co[1] + b.co[1]) / 2, (a.co[2] + b.co[2]) / 2],
    (a.weight + b.weight) / 2,
  );

/** Surface edit operators (Blender §5): move/weight a control point,
 * switch direction (reverse U/V rows, or transpose for both), toggle
 * cyclic, extrude the last row/column outward along its edge
 * direction, subdivide by inserting interpolated rows/columns, and
 * delete a row/column. Guards keep the net at least 2x2. */
export function applySurfaceOperator(
  surface: BlenderSurface,
  operator: SurfaceOperator,
): BlenderSurface {
  const rows = grid(surface);
  switch (operator.type) {
    case 'movePoint':
    case 'setWeight': {
      const target = surface.points[operator.pointIndex];
      if (!target) throw new Error(`Control point ${operator.pointIndex} does not exist`);
      const points = surface.points.map((cp, i) =>
        i === operator.pointIndex
          ? operator.type === 'movePoint'
            ? { ...cp, co: operator.co }
            : { ...cp, weight: Math.max(0.001, operator.weight) }
          : cp,
      );
      return { ...surface, points };
    }
    case 'switchDirection': {
      if (operator.axis === 'u')
        return fromGrid(
          surface,
          rows.map((row) => [...row].reverse()),
        );
      if (operator.axis === 'v') return fromGrid(surface, [...rows].reverse());
      // Both: transpose the net and swap the direction settings.
      const transposed = (rows[0] as BlenderSurfacePoint[]).map((_, u) =>
        rows.map((row) => row[u] as BlenderSurfacePoint),
      );
      return {
        ...fromGrid(surface, transposed),
        orderU: surface.orderV,
        orderV: surface.orderU,
        cyclicU: surface.cyclicV,
        cyclicV: surface.cyclicU,
        endpointU: surface.endpointV,
        endpointV: surface.endpointU,
        resolutionU: surface.resolutionV,
        resolutionV: surface.resolutionU,
      };
    }
    case 'toggleCyclic':
      return operator.axis === 'u'
        ? { ...surface, cyclicU: !surface.cyclicU }
        : { ...surface, cyclicV: !surface.cyclicV };
    case 'extrude': {
      if (operator.axis === 'v') {
        const last = rows[rows.length - 1] as BlenderSurfacePoint[];
        const prev = rows[rows.length - 2] as BlenderSurfacePoint[];
        const next = last.map((cp, u) => {
          const before = prev[u] as BlenderSurfacePoint;
          return point(
            [
              cp.co[0] + (cp.co[0] - before.co[0]),
              cp.co[1] + (cp.co[1] - before.co[1]),
              cp.co[2] + (cp.co[2] - before.co[2]),
            ],
            cp.weight,
          );
        });
        return fromGrid(surface, [...rows, next]);
      }
      return fromGrid(
        surface,
        rows.map((row) => {
          const last = row[row.length - 1] as BlenderSurfacePoint;
          const prev = row[row.length - 2] as BlenderSurfacePoint;
          return [
            ...row,
            point(
              [
                last.co[0] + (last.co[0] - prev.co[0]),
                last.co[1] + (last.co[1] - prev.co[1]),
                last.co[2] + (last.co[2] - prev.co[2]),
              ],
              last.weight,
            ),
          ];
        }),
      );
    }
    case 'subdivide': {
      if (operator.axis === 'v') {
        const next: BlenderSurfacePoint[][] = [];
        rows.forEach((row, v) => {
          next.push(row);
          const below = rows[v + 1] ?? (surface.cyclicV ? rows[0] : undefined);
          if (below) next.push(row.map((cp, u) => midpoint(cp, below[u] as BlenderSurfacePoint)));
        });
        return fromGrid(surface, next);
      }
      return fromGrid(
        surface,
        rows.map((row) => {
          const next: BlenderSurfacePoint[] = [];
          row.forEach((cp, u) => {
            next.push(cp);
            const right = row[u + 1] ?? (surface.cyclicU ? row[0] : undefined);
            if (right) next.push(midpoint(cp, right));
          });
          return next;
        }),
      );
    }
    case 'deleteRow': {
      if (operator.axis === 'v') {
        if (surface.pointsV <= 2) throw new Error('Surface needs at least 2 rows in V');
        if (!rows[operator.index]) throw new Error(`Row ${operator.index} does not exist`);
        return fromGrid(
          surface,
          rows.filter((_, v) => v !== operator.index),
        );
      }
      if (surface.pointsU <= 2) throw new Error('Surface needs at least 2 columns in U');
      if (operator.index < 0 || operator.index >= surface.pointsU) {
        throw new Error(`Column ${operator.index} does not exist`);
      }
      return fromGrid(
        surface,
        rows.map((row) => row.filter((_, u) => u !== operator.index)),
      );
    }
  }
}
