/**
 * Tangent construction plane engine (Fusion parity §4:
 * "Construction plane: tangent to cylindrical face"). Pure
 * catalogue + resolution shared by the panel, the
 * cad.tangentPlane.* procedures (auto-MCP) and tests; the OCCT
 * kernel (packages/server/src/cad/kernel.py `plane_frame`)
 * re-derives the identical frame at recompute, so a sketch hosted
 * on the plane (`planeId`) sits tangent to the cylinder. Units mm.
 * Junk-tolerant: never throws, warnings name the junk.
 *
 * Semantics: the cylinder is named numerically — a point on its
 * axis (`centre`), the axis direction, the radius, and
 * `angleDeg` around the axis. Angle 0 is the radial direction
 * obtained by projecting a deterministic helper (world Z, or X
 * when the axis is near Z) perpendicular to the axis; for a
 * Z-axis cylinder angle 0 therefore points +X and the frame
 * matches the `tangent-cylinder` sketch host exactly
 * (x circumferential, y axial, normal radial). `flip` puts the
 * plane on the opposite side with the normal pointing outward
 * there. The plane origin is the tangent point; its distance
 * from the axis is exactly the radius, and the normal is
 * perpendicular to the axis, so the plane touches the cylinder
 * along the axial line through the origin.
 */

import type {
  CadConstructionPlaneFeature,
  CadPrimitiveFeature,
  CadTangentCylinder,
} from '../cad-types/part-01';

export type { CadTangentCylinder };
export type Vec3 = [number, number, number];

export function solidTangentPlaneCatalogue() {
  return {
    modes: ['tangent'] as const,
    defaults: {
      centre: [0, 0, 0] as Vec3,
      axis: [0, 0, 1] as Vec3,
      radius: 10,
      angleDeg: 0,
      flip: false,
    },
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
/** Collapse -0 so frames compare and serialise cleanly. */
const clean = (a: Vec3): Vec3 => a.map((c) => (c === 0 ? 0 : c)) as Vec3;

function vec3Of(value: unknown, fallback: Vec3): Vec3 {
  if (!Array.isArray(value)) return fallback;
  return [
    finite(value[0], fallback[0]),
    finite(value[1], fallback[1]),
    finite(value[2], fallback[2]),
  ];
}

/** Rodrigues rotation of `v` about unit `axis` by `angleDeg`. */
function rotate(v: Vec3, axis: Vec3, angleDeg: number): Vec3 {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return add(add(scale(v, cos), scale(cross(axis, v), sin)), scale(axis, dot(axis, v) * (1 - cos)));
}

export interface TangentPlaneInput {
  centre?: Vec3 | undefined;
  axis?: Vec3 | undefined;
  radius?: number | undefined;
  angleDeg?: number | undefined;
  flip?: boolean | undefined;
}

export interface ResolvedTangentPlane {
  centre: Vec3;
  /** Unit cylinder axis (the plane's y axis). */
  axis: Vec3;
  radius: number;
  /** Normalised to [0, 360). */
  angleDeg: number;
  flip: boolean;
  /** Tangent point: centre + radius · normal. */
  origin: Vec3;
  /** Circumferential direction. */
  xAxis: Vec3;
  /** Axial direction (unit axis). */
  yAxis: Vec3;
  /** Radial outward direction at the tangent point. */
  normal: Vec3;
  warnings: string[];
}

export function resolveTangentPlane(input: TangentPlaneInput = {}): ResolvedTangentPlane {
  const warnings: string[] = [];
  const centre = vec3Of(input.centre, [0, 0, 0]);
  let axis = vec3Of(input.axis, [0, 0, 1]);
  if (length(axis) < 1e-12) {
    warnings.push('cylinder axis has zero length; using +Z');
    axis = [0, 0, 1];
  }
  axis = scale(axis, 1 / length(axis));

  let radius = finite(input.radius, 10);
  if (radius <= 0) {
    warnings.push(`cylinder radius must be positive (got ${radius}); using 10`);
    radius = 10;
  }
  const rawAngle = finite(input.angleDeg, 0);
  const angleDeg = ((rawAngle % 360) + 360) % 360;
  const flip = input.flip === true;

  const helper: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const projected = add(helper, scale(axis, -dot(helper, axis)));
  const reference = scale(projected, 1 / length(projected));
  let normal = rotate(reference, axis, angleDeg);
  if (flip) normal = scale(normal, -1);
  const yAxis = axis;
  const xAxis = cross(yAxis, normal);
  const origin = add(centre, scale(normal, radius));
  return {
    centre: clean(centre),
    axis: clean(axis),
    radius,
    angleDeg,
    flip,
    origin: clean(origin),
    xAxis: clean(xAxis),
    yAxis: clean(yAxis),
    normal: clean(normal),
    warnings,
  };
}

/** Build the timeline feature for a tangent construction plane. */
export function tangentPlaneFeature(args: {
  id: string;
  name: string;
  centre?: Vec3 | undefined;
  axis?: Vec3 | undefined;
  radius?: number | undefined;
  angleDeg?: number | undefined;
  flip?: boolean | undefined;
}): CadConstructionPlaneFeature {
  const resolved = resolveTangentPlane(args);
  const tangentCylinder: CadTangentCylinder = {
    centre: resolved.centre,
    axis: resolved.axis,
    radius: resolved.radius,
    angleDeg: resolved.angleDeg,
    ...(resolved.flip ? { flip: true } : {}),
  };
  return {
    id: args.id,
    kind: 'constructionPlane',
    name: args.name,
    mode: 'tangent',
    basePlane: 'XY',
    offset: 0,
    tangentCylinder,
    visible: true,
  };
}

/**
 * Tangent-plane input naming a cylinder primitive's lateral face
 * (primitives are Z-axis, centred on `origin`, size[0] = radius),
 * or null when the feature is not a cylinder primitive.
 */
export function tangentPlaneFromPrimitive(
  feature: CadPrimitiveFeature,
  angleDeg = 0,
): TangentPlaneInput | null {
  if (feature.shape !== 'cylinder') return null;
  return {
    centre: [...feature.origin] as Vec3,
    axis: [0, 0, 1],
    radius: feature.size[0],
    angleDeg,
  };
}
