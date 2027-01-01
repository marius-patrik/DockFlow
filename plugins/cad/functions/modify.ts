/**
 * Draft / combine / move / align depth engine (Fusion parity §4,
 * slice 31; contract .agents/requirements/cad-draft-combine.md). Pure
 * catalogue + resolution shared by the panel, the cad.modify.*
 * procedures (auto-MCP) and tests; the OCCT kernel re-derives
 * geometry from the same fields. Units mm/degrees. Junk-tolerant.
 */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  CadAlignFace,
  CadAlignFeature,
  CadAxis,
  CadCombineFeature,
  CadCombineOperation,
  CadDraftFeature,
  CadMoveFeature,
  CadToolShape,
} from './cad-types';

export type { CadAlignFace, CadAxis, CadCombineOperation, CadToolShape };
export type Vec3 = [number, number, number];
export type BBox = { min: Vec3; max: Vec3 };

export const PULL_AXES: CadAxis[] = ['x', 'y', 'z'];
export const COMBINE_OPERATIONS: CadCombineOperation[] = ['join', 'cut', 'intersect'];
export const TOOL_SHAPES: CadToolShape[] = ['box', 'cylinder', 'sphere', 'cone', 'torus'];
export const ALIGN_FACES: CadAlignFace[] = ['min', 'max', 'centre'];

export function modifyCatalogue() {
  return {
    pullAxes: PULL_AXES,
    combineOperations: COMBINE_OPERATIONS,
    toolShapes: TOOL_SHAPES,
    alignFaces: ALIGN_FACES,
    maxDraftAngleDeg: 89,
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], fallback[0]), finite(value[1], fallback[1]), finite(value[2], fallback[2])]
    : fallback;

const axisIndex = (axis: CadAxis): 0 | 1 | 2 => (axis === 'x' ? 0 : axis === 'y' ? 1 : 2);

const axisVector = (axis: CadAxis, sign: 1 | -1): Vec3 => {
  const v: Vec3 = [0, 0, 0];
  v[axisIndex(axis)] = sign;
  return v;
};

export interface ResolvedDraft {
  pullAxis: CadAxis;
  pullDirection: Vec3;
  angle: number;
  angle2: number;
  split: boolean;
  partingOffset: number | null;
  warnings: string[];
}

export function resolveDraft(feature: Partial<CadDraftFeature>, bbox?: BBox): ResolvedDraft {
  const warnings: string[] = [];
  const pullAxis = PULL_AXES.includes(feature.pullAxis as CadAxis)
    ? (feature.pullAxis as CadAxis)
    : 'z';
  const angle = finite(feature.angle, 5);
  if (angle === 0) warnings.push('draft angle is zero; body unchanged by kernel error');
  if (Math.abs(angle) >= 89) warnings.push('draft angle must be within ±89 degrees');
  const split = feature.split === true;
  const angle2 = finite(feature.angle2, angle);
  if (split && Math.abs(angle2) >= 89) {
    warnings.push('second-side draft angle must be within ±89 degrees');
  }
  let partingOffset: number | null =
    feature.partingOffset === undefined ? null : finite(feature.partingOffset, 0);
  if (partingOffset === null && bbox) {
    partingOffset = bbox.min[axisIndex(pullAxis)];
  }
  if (bbox && partingOffset !== null) {
    const lo = bbox.min[axisIndex(pullAxis)];
    const hi = bbox.max[axisIndex(pullAxis)];
    if (partingOffset < lo || partingOffset > hi) {
      warnings.push('parting plane lies outside the body bounds');
    }
    if (split && (partingOffset <= lo || partingOffset >= hi)) {
      warnings.push('split draft needs the parting plane inside the body');
    }
  }
  return {
    pullAxis,
    pullDirection: axisVector(pullAxis, feature.flip ? -1 : 1),
    angle,
    angle2,
    split,
    partingOffset,
    warnings,
  };
}

export interface ResolvedMove {
  translation: Vec3;
  pointToPoint: boolean;
  rotationAxis: CadAxis;
  rotationAngle: number;
  rotationPoint: Vec3;
  copy: boolean;
}

export function resolveMove(feature: PartialUndefined<CadMoveFeature>): ResolvedMove {
  const pointToPoint = feature.fromPoint !== undefined && feature.toPoint !== undefined;
  const from = vec(feature.fromPoint, [0, 0, 0]);
  const to = vec(feature.toPoint, [0, 0, 0]);
  return {
    translation: pointToPoint
      ? [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      : vec(feature.translation, [0, 0, 0]),
    pointToPoint,
    rotationAxis: PULL_AXES.includes(feature.rotationAxis as CadAxis)
      ? (feature.rotationAxis as CadAxis)
      : 'z',
    rotationAngle: finite(feature.rotationAngle, 0),
    rotationPoint: vec(feature.rotationPoint, [0, 0, 0]),
    copy: feature.copy === true,
  };
}

export interface ResolvedAlign {
  axis: CadAxis;
  face: CadAlignFace;
  target: number;
  translation: Vec3;
  warnings: string[];
}

export function resolveAlign(feature: Partial<CadAlignFeature>, bbox?: BBox): ResolvedAlign {
  const warnings: string[] = [];
  const axis = PULL_AXES.includes(feature.axis as CadAxis) ? (feature.axis as CadAxis) : 'z';
  const face = ALIGN_FACES.includes(feature.face as CadAlignFace)
    ? (feature.face as CadAlignFace)
    : 'min';
  const target = finite(feature.target, 0);
  const translation: Vec3 = [0, 0, 0];
  if (!bbox) {
    warnings.push('align needs body bounds to resolve a translation');
  } else {
    const i = axisIndex(axis);
    const current =
      face === 'min' ? bbox.min[i] : face === 'max' ? bbox.max[i] : (bbox.min[i] + bbox.max[i]) / 2;
    translation[i] = target - current;
  }
  return { axis, face, target, translation, warnings };
}

/** Analytic primitive volume (same size semantics as the kernel). */
export function toolVolume(shape: CadToolShape, size: Vec3): number {
  const [a, b, c] = size.map((v) => Math.max(0, finite(v, 0))) as Vec3;
  switch (shape) {
    case 'box':
      return a * b * c;
    case 'cylinder':
      return Math.PI * a * a * b;
    case 'sphere':
      return (4 / 3) * Math.PI * a ** 3;
    case 'cone':
      return (Math.PI * c * (a * a + a * b + b * b)) / 3;
    case 'torus':
      return 2 * Math.PI * Math.PI * a * b * b;
  }
}

export interface ResolvedCombine {
  operation: CadCombineOperation;
  toolShape: CadToolShape;
  toolSize: Vec3;
  toolOrigin: Vec3;
  keepTool: boolean;
  toolVolume: number;
  warnings: string[];
}

export function resolveCombine(feature: Partial<CadCombineFeature>): ResolvedCombine {
  const warnings: string[] = [];
  const operation = COMBINE_OPERATIONS.includes(feature.operation as CadCombineOperation)
    ? (feature.operation as CadCombineOperation)
    : 'join';
  const toolShape = TOOL_SHAPES.includes(feature.toolShape as CadToolShape)
    ? (feature.toolShape as CadToolShape)
    : 'box';
  const toolSize = vec(feature.toolSize, [10, 10, 10]);
  if (toolSize.some((v) => v <= 0)) warnings.push('tool size must be positive');
  const keepTool = feature.keepTool === true;
  if (keepTool && operation === 'join') {
    warnings.push('keep-tool with join keeps the tool as a separate solid too');
  }
  return {
    operation,
    toolShape,
    toolSize,
    toolOrigin: vec(feature.toolOrigin, [0, 0, 0]),
    keepTool,
    toolVolume: toolVolume(toolShape, toolSize),
    warnings,
  };
}
