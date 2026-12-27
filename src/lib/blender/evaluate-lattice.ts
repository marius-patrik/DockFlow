import { evaluateTransform } from './evaluate-constraints';
import type {
  BlenderLattice,
  BlenderMesh,
  BlenderObject,
  BlenderTransform,
  LatticeInterpolation,
  Vec3,
} from './scene-types';

/** Lattice objects + lattice deformation (slice 11, parity §5 + §3
 * Deform — Lattice). Pure + deterministic: server is authoritative
 * (blender.lattice* procedures, evaluatedObject, applyModifier, glTF
 * export), client runs the same code as viewport echo.
 *
 * The control grid spans the unit box [-0.5, 0.5]^3 in lattice-object
 * local space; the object transform places/scales/rotates that box in
 * the world. Deformation maps a vertex target-local -> world ->
 * lattice-local, evaluates the tensor-product interpolation of the
 * control points at the normalised box coordinates, then maps back
 * lattice-local -> world -> target-local, blended by strength. */

export const MAX_LATTICE_POINTS = 32768;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function latticePointIndex(
  lattice: Pick<BlenderLattice, 'resolutionU' | 'resolutionV'>,
  u: number,
  v: number,
  w: number,
): number {
  return (w * lattice.resolutionV + v) * lattice.resolutionU + u;
}

/** Rest-grid position of control point (u, v, w): the identity grid. */
export function latticeRestPoint(
  lattice: Pick<BlenderLattice, 'resolutionU' | 'resolutionV' | 'resolutionW'>,
  u: number,
  v: number,
  w: number,
): Vec3 {
  const at = (index: number, count: number) => (count <= 1 ? 0 : index / (count - 1) - 0.5);
  return [at(u, lattice.resolutionU), at(v, lattice.resolutionV), at(w, lattice.resolutionW)];
}

function restPoints(resolutionU: number, resolutionV: number, resolutionW: number): Vec3[] {
  const points: Vec3[] = [];
  for (let w = 0; w < resolutionW; w++) {
    for (let v = 0; v < resolutionV; v++) {
      for (let u = 0; u < resolutionU; u++) {
        points.push(latticeRestPoint({ resolutionU, resolutionV, resolutionW }, u, v, w));
      }
    }
  }
  return points;
}

export function defaultLattice(): BlenderLattice {
  return {
    points: restPoints(2, 2, 2),
    resolutionU: 2,
    resolutionV: 2,
    resolutionW: 2,
    interpolationU: 'bspline',
    interpolationV: 'bspline',
    interpolationW: 'bspline',
    useOutside: false,
  };
}

/** Interpolation weights along one axis at normalised coordinate t
 * (0..1 across the box; outside values extrapolate). Returns merged
 * [pointIndex, weight] pairs summing to 1. Cardinal is Catmull-Rom
 * (interpolating, overshoots), B-spline is the cubic B-spline basis
 * (smooth, does not reach the outer points) — Blender's KEY_CARDINAL
 * / KEY_BSPLINE behaviour. With only 2 points every type is linear. */
export function latticeAxisWeights(
  count: number,
  interpolation: LatticeInterpolation,
  t: number,
): Array<[number, number]> {
  if (count <= 1) return [[0, 1]];
  const x = t * (count - 1);
  if (interpolation === 'linear' || count === 2) {
    const i = clamp(Math.floor(x), 0, count - 2);
    const f = x - i;
    return [
      [i, 1 - f],
      [i + 1, f],
    ];
  }
  const i = clamp(Math.floor(x), 0, count - 2);
  const f = x - i;
  const f2 = f * f;
  const f3 = f2 * f;
  const basis =
    interpolation === 'cardinal'
      ? [
          -0.5 * f3 + f2 - 0.5 * f,
          1.5 * f3 - 2.5 * f2 + 1,
          -1.5 * f3 + 2 * f2 + 0.5 * f,
          0.5 * f3 - 0.5 * f2,
        ]
      : [(1 - f) ** 3 / 6, (3 * f3 - 6 * f2 + 4) / 6, (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, f3 / 6];
  const merged = new Map<number, number>();
  basis.forEach((weight, offset) => {
    const index = clamp(i - 1 + offset, 0, count - 1);
    merged.set(index, (merged.get(index) ?? 0) + weight);
  });
  return [...merged.entries()].filter(([, weight]) => Math.abs(weight) > 1e-15);
}

/** Interpolated control-grid position at normalised box coordinates
 * (u, v, w in 0..1 across [-0.5, 0.5]^3), in lattice local space. */
export function evaluateLatticePoint(
  lattice: BlenderLattice,
  u: number,
  v: number,
  w: number,
): Vec3 {
  const weightsU = latticeAxisWeights(lattice.resolutionU, lattice.interpolationU, u);
  const weightsV = latticeAxisWeights(lattice.resolutionV, lattice.interpolationV, v);
  const weightsW = latticeAxisWeights(lattice.resolutionW, lattice.interpolationW, w);
  const out: Vec3 = [0, 0, 0];
  for (const [iw, ww] of weightsW) {
    for (const [iv, wv] of weightsV) {
      for (const [iu, wu] of weightsU) {
        const point = lattice.points[latticePointIndex(lattice, iu, iv, iw)] as Vec3;
        const weight = wu * wv * ww;
        out[0] += point[0] * weight;
        out[1] += point[1] * weight;
        out[2] += point[2] * weight;
      }
    }
  }
  return out;
}

type Mat3 = [Vec3, Vec3, Vec3];

/** Rotation matrix for Euler XYZ (three.js viewport convention:
 * R = Rx * Ry * Rz). */
function rotationMatrix([x, y, z]: Vec3): Mat3 {
  const cx = Math.cos(x);
  const sx = Math.sin(x);
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const cz = Math.cos(z);
  const sz = Math.sin(z);
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}

const applyMatrix = (m: Mat3, v: Vec3): Vec3 =>
  m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec3;

const applyTransposed = (m: Mat3, v: Vec3): Vec3 =>
  [0, 1, 2].map(
    (axis) =>
      (m[0][axis] as number) * v[0] + (m[1][axis] as number) * v[1] + (m[2][axis] as number) * v[2],
  ) as Vec3;

/** Local -> world: position + R * (scale * point). */
export function transformPoint(transform: BlenderTransform, point: Vec3): Vec3 {
  const scaled: Vec3 = [
    point[0] * transform.scale[0],
    point[1] * transform.scale[1],
    point[2] * transform.scale[2],
  ];
  const rotated = applyMatrix(rotationMatrix(transform.rotation), scaled);
  return [
    rotated[0] + transform.position[0],
    rotated[1] + transform.position[1],
    rotated[2] + transform.position[2],
  ];
}

/** World -> local, the inverse of transformPoint. Zero scale axes
 * collapse to the origin on that axis instead of dividing by zero. */
export function inverseTransformPoint(transform: BlenderTransform, point: Vec3): Vec3 {
  const delta: Vec3 = [
    point[0] - transform.position[0],
    point[1] - transform.position[1],
    point[2] - transform.position[2],
  ];
  const unrotated = applyTransposed(rotationMatrix(transform.rotation), delta);
  return unrotated.map((value, axis) => {
    const scale = transform.scale[axis] as number;
    return Math.abs(scale) < 1e-12 ? 0 : value / scale;
  }) as Vec3;
}

export interface LatticeDeformContext {
  /** The object whose mesh is being deformed. */
  object: BlenderObject;
  /** All scene objects (lattice lookup + constraint evaluation). */
  objects: BlenderObject[];
  /** Full document (geometry-nodes modifier evaluation, slice 27). */
  document?: import('./scene-types').BlenderSceneDocument;
}

/** Deform a mesh by a lattice object (the Lattice modifier core).
 * Vertices outside the lattice box stay put unless the lattice has
 * useOutside set; strength blends deformed against original. */
export function latticeDeformMesh(
  mesh: BlenderMesh,
  latticeObject: BlenderObject,
  context: LatticeDeformContext,
  strength: number,
): BlenderMesh {
  const lattice = latticeObject.lattice;
  if (!lattice || latticeObject.id === context.object.id || strength === 0) {
    return {
      vertices: mesh.vertices.map((v) => [...v] as Vec3),
      faces: mesh.faces.map((f) => [...f]),
      ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    };
  }
  const targetTransform = evaluateTransform(context.object, context.objects);
  const latticeTransform = evaluateTransform(latticeObject, context.objects);
  const vertices = mesh.vertices.map((vertex) => {
    const world = transformPoint(targetTransform, vertex);
    const local = inverseTransformPoint(latticeTransform, world);
    const u = local[0] + 0.5;
    const v = local[1] + 0.5;
    const w = local[2] + 0.5;
    const outside = u < 0 || u > 1 || v < 0 || v > 1 || w < 0 || w > 1;
    if (outside && !lattice.useOutside) return [...vertex] as Vec3;
    const deformedLocal = evaluateLatticePoint(lattice, u, v, w);
    const deformedWorld = transformPoint(latticeTransform, deformedLocal);
    const deformed = inverseTransformPoint(targetTransform, deformedWorld);
    return vertex.map(
      (value, axis) => value + ((deformed[axis] as number) - value) * strength,
    ) as Vec3;
  });
  return {
    vertices,
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

export type LatticeOperator =
  | { type: 'movePoint'; pointIndex: number; co: Vec3 }
  | { type: 'setResolution'; axis: 'u' | 'v' | 'w'; count: number }
  | { type: 'setInterpolation'; axis: 'u' | 'v' | 'w'; interpolation: LatticeInterpolation }
  | { type: 'setUseOutside'; useOutside: boolean }
  | { type: 'resetPoints' }
  | { type: 'mirrorPoints'; axis: 'u' | 'v' | 'w' };

const AXIS_KEY = {
  u: 'resolutionU',
  v: 'resolutionV',
  w: 'resolutionW',
} as const;
const INTERPOLATION_KEY = {
  u: 'interpolationU',
  v: 'interpolationV',
  w: 'interpolationW',
} as const;

/** Resample the grid to a new resolution, preserving the deformed
 * shape: each new point samples the old grid's interpolation at its
 * normalised position (trilinear over the old points, independent of
 * the interpolation types so identity grids stay identity). */
function resampleLattice(
  lattice: BlenderLattice,
  resolutionU: number,
  resolutionV: number,
  resolutionW: number,
): BlenderLattice {
  const probe: BlenderLattice = {
    ...lattice,
    interpolationU: 'linear',
    interpolationV: 'linear',
    interpolationW: 'linear',
  };
  const points: Vec3[] = [];
  for (let w = 0; w < resolutionW; w++) {
    for (let v = 0; v < resolutionV; v++) {
      for (let u = 0; u < resolutionU; u++) {
        points.push(
          evaluateLatticePoint(
            probe,
            resolutionU <= 1 ? 0.5 : u / (resolutionU - 1),
            resolutionV <= 1 ? 0.5 : v / (resolutionV - 1),
            resolutionW <= 1 ? 0.5 : w / (resolutionW - 1),
          ),
        );
      }
    }
  }
  return { ...lattice, points, resolutionU, resolutionV, resolutionW };
}

export function applyLatticeOperator(
  lattice: BlenderLattice,
  operator: LatticeOperator,
): BlenderLattice {
  switch (operator.type) {
    case 'movePoint': {
      if (operator.pointIndex < 0 || operator.pointIndex >= lattice.points.length) {
        throw new Error(`Lattice point index ${operator.pointIndex} out of range`);
      }
      return {
        ...lattice,
        points: lattice.points.map((point, index) =>
          index === operator.pointIndex ? ([...operator.co] as Vec3) : point,
        ),
      };
    }
    case 'setResolution': {
      const count = clamp(Math.round(operator.count), 2, 64);
      const next = {
        resolutionU: lattice.resolutionU,
        resolutionV: lattice.resolutionV,
        resolutionW: lattice.resolutionW,
        [AXIS_KEY[operator.axis]]: count,
      };
      if (next.resolutionU * next.resolutionV * next.resolutionW > MAX_LATTICE_POINTS) {
        throw new Error(`Lattice would exceed ${MAX_LATTICE_POINTS} control points`);
      }
      return resampleLattice(lattice, next.resolutionU, next.resolutionV, next.resolutionW);
    }
    case 'setInterpolation':
      return { ...lattice, [INTERPOLATION_KEY[operator.axis]]: operator.interpolation };
    case 'setUseOutside':
      return { ...lattice, useOutside: operator.useOutside };
    case 'resetPoints':
      return {
        ...lattice,
        points: restPoints(lattice.resolutionU, lattice.resolutionV, lattice.resolutionW),
      };
    case 'mirrorPoints': {
      const axisIndex = operator.axis === 'u' ? 0 : operator.axis === 'v' ? 1 : 2;
      const counts = [lattice.resolutionU, lattice.resolutionV, lattice.resolutionW];
      const points = lattice.points.map((_, index) => {
        const u = index % lattice.resolutionU;
        const v = Math.floor(index / lattice.resolutionU) % lattice.resolutionV;
        const w = Math.floor(index / (lattice.resolutionU * lattice.resolutionV));
        const coords = [u, v, w];
        coords[axisIndex] = (counts[axisIndex] as number) - 1 - (coords[axisIndex] as number);
        const source = lattice.points[
          latticePointIndex(lattice, coords[0] as number, coords[1] as number, coords[2] as number)
        ] as Vec3;
        const mirrored = [...source] as Vec3;
        mirrored[axisIndex] = -(mirrored[axisIndex] as number);
        return mirrored;
      });
      return { ...lattice, points };
    }
  }
}

export interface LatticeStatistics {
  resolutionU: number;
  resolutionV: number;
  resolutionW: number;
  pointCount: number;
  interpolationU: LatticeInterpolation;
  interpolationV: LatticeInterpolation;
  interpolationW: LatticeInterpolation;
  useOutside: boolean;
  bounds: { min: Vec3; max: Vec3 };
  /** Largest distance any control point sits from its rest position. */
  maxDisplacement: number;
}

export function latticeStatistics(lattice: BlenderLattice): LatticeStatistics {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let maxDisplacement = 0;
  lattice.points.forEach((point, index) => {
    const u = index % lattice.resolutionU;
    const v = Math.floor(index / lattice.resolutionU) % lattice.resolutionV;
    const w = Math.floor(index / (lattice.resolutionU * lattice.resolutionV));
    const rest = latticeRestPoint(lattice, u, v, w);
    maxDisplacement = Math.max(
      maxDisplacement,
      Math.hypot(point[0] - rest[0], point[1] - rest[1], point[2] - rest[2]),
    );
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, point[axis] as number);
      max[axis] = Math.max(max[axis] as number, point[axis] as number);
    }
  });
  return {
    resolutionU: lattice.resolutionU,
    resolutionV: lattice.resolutionV,
    resolutionW: lattice.resolutionW,
    pointCount: lattice.points.length,
    interpolationU: lattice.interpolationU,
    interpolationV: lattice.interpolationV,
    interpolationW: lattice.interpolationW,
    useOutside: lattice.useOutside,
    bounds: { min, max },
    maxDisplacement,
  };
}
