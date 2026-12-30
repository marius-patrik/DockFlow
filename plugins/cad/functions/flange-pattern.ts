/**
 * Flange-only mirror/pattern resolution (Fusion parity §7: mirror and
 * pattern of flanges and bends, without patterning the whole body).
 * Pure engine shared by the panel, the cad.pattern.flange* procedures
 * (auto-MCP) and tests. A flange is its bend-line segment, the outward
 * direction in the base plane, bend angle/radius and straight leg
 * length beyond the bend; each copy carries the transformed bend
 * line, leg/tip geometry, bend allowance and corner relief, so the
 * flat pattern and the folded model read the same numbers. Units mm,
 * angles degrees. Fail-closed: junk, degenerate geometry and
 * out-of-limit values refuse by name, nothing is silently clamped.
 * Kernel feature emission for the copies remains panel/kernel work.
 */

export type Vec3 = [number, number, number];

export const FLANGE_PATTERN_OPERATIONS = ['mirror', 'rectangular', 'circular'] as const;
export type FlangePatternOperationKind = (typeof FLANGE_PATTERN_OPERATIONS)[number];

export const FLANGE_RELIEF_SHAPES = ['rectangular', 'round', 'tear'] as const;
export type FlangeReliefShape = (typeof FLANGE_RELIEF_SHAPES)[number];
export type FlangeReliefSide = 'left' | 'right' | 'both';

export interface CadFlangeRelief {
  shape: FlangeReliefShape;
  widthMm: number;
  depthMm: number;
  side?: FlangeReliefSide | undefined;
}

export interface CadFlangeDescriptor {
  id: string;
  /** Bend-line segment endpoints. */
  edgeStart: Vec3;
  edgeEnd: Vec3;
  /** Direction in the base plane away from the base material. */
  outward: Vec3;
  /** Angle between the outward direction and the flange leg (90 = upright). */
  bendAngleDeg: number;
  bendRadiusMm: number;
  /** Straight leg length beyond the bend. */
  flangeLengthMm: number;
  thicknessMm?: number | undefined;
  /** Neutral-axis position 0..1, default 0.44. */
  kFactor?: number | undefined;
  relief?: CadFlangeRelief | undefined;
}

export type FlangePatternOperation =
  | {
      kind: 'mirror';
      planePoint: Vec3;
      planeNormal: Vec3;
      /** Keep the source flange alongside its mirror copy (default true). */
      includeOriginal?: boolean | undefined;
    }
  | {
      kind: 'rectangular';
      direction: Vec3;
      count: number;
      spacingMm?: number | undefined;
      extentMm?: number | undefined;
      secondDirection?: Vec3 | undefined;
      secondCount?: number | undefined;
      secondSpacingMm?: number | undefined;
      secondExtentMm?: number | undefined;
    }
  | {
      kind: 'circular';
      axisPoint: Vec3;
      axisDirection: Vec3;
      count: number;
      /** Default 360 (step = total/count); partial arcs step total/(count-1). */
      totalAngleDeg?: number | undefined;
    };

export interface FlangePatternInput {
  flanges: CadFlangeDescriptor[];
  operation: FlangePatternOperation;
  /** Instance indices to suppress; the original (index 0 per copy set) stays. */
  suppressedInstances?: number[] | undefined;
}

export interface ResolvedFlangeInstance {
  index: number;
  sourceId: string;
  /** Copy ordinal within the operation (0 = original position). */
  copy: number;
  mirrored: boolean;
  suppressed: boolean;
  edgeStart: Vec3;
  edgeEnd: Vec3;
  edgeDirection: Vec3;
  outward: Vec3;
  legDirection: Vec3;
  tipStart: Vec3;
  tipEnd: Vec3;
  bendAngleDeg: number;
  bendRadiusMm: number;
  flangeLengthMm: number;
  /** Neutral-axis arc length of the bend. */
  bendAllowanceMm: number;
  /** Straight leg plus bend allowance: flat-pattern developed length. */
  developedLengthMm: number;
  relief: (CadFlangeRelief & { side: FlangeReliefSide }) | null;
}

export interface ResolvedFlangePattern {
  ok: boolean;
  operation: FlangePatternOperationKind;
  instances: ResolvedFlangeInstance[];
  /** Instances actually placed (suppressed excluded). */
  placedCount: number;
  refusals: string[];
  warnings: string[];
}

export const FLANGE_PATTERN_MAX_FLANGES = 200;
export const FLANGE_PATTERN_MAX_INSTANCES = 1000;
export const FLANGE_PATTERN_DEFAULT_K_FACTOR = 0.44;

export function flangePatternCatalogue() {
  return {
    operations: FLANGE_PATTERN_OPERATIONS,
    reliefShapes: FLANGE_RELIEF_SHAPES,
    reliefSides: ['left', 'right', 'both'] as const,
    maxFlanges: FLANGE_PATTERN_MAX_FLANGES,
    maxInstances: FLANGE_PATTERN_MAX_INSTANCES,
    defaultKFactor: FLANGE_PATTERN_DEFAULT_K_FACTOR,
    mirrorFlipsReliefSide: true,
    bendAngleConvention: 'angle between base-plane outward direction and flange leg',
  };
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isVec = (value: unknown): value is Vec3 =>
  Array.isArray(value) && value.length === 3 && value.every(finite);
const round6 = (value: number): number => Math.round(value * 1e6) / 1e6 || 0;
const roundVec = (v: Vec3): Vec3 => [round6(v[0]), round6(v[1]), round6(v[2])];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));

interface Copy {
  mirrored: boolean;
  point: (p: Vec3) => Vec3;
  vector: (v: Vec3) => Vec3;
}

const IDENTITY: Copy = { mirrored: false, point: (p) => p, vector: (v) => v };

function axisStep(
  label: string,
  count: unknown,
  spacing: unknown,
  extent: unknown,
  refusals: string[],
): number[] {
  if (!finite(count) || !Number.isInteger(count) || count < 1 || count > 100) {
    refusals.push(`${label} count must be an integer in 1..100`);
    return [0];
  }
  if (count === 1) return [0];
  if (finite(spacing) === finite(extent)) {
    refusals.push(`${label} needs exactly one of spacingMm/extentMm when count > 1`);
    return [0];
  }
  const step = finite(spacing) ? spacing : (extent as number) / (count - 1);
  if (step === 0) refusals.push(`${label} step is zero; copies would coincide`);
  return Array.from({ length: count }, (_, i) => i * step);
}

function mirrorCopies(
  operation: Extract<FlangePatternOperation, { kind: 'mirror' }>,
  refusals: string[],
): Copy[] {
  {
    if (!isVec(operation.planePoint) || !isVec(operation.planeNormal)) {
      refusals.push('mirror plane point/normal must be finite vectors');
      return [];
    }
    if (length(operation.planeNormal) <= 1e-12) {
      refusals.push('mirror plane normal is zero');
      return [];
    }
    const normal = unit(operation.planeNormal);
    const reflectVector = (v: Vec3): Vec3 => sub(v, scale(normal, 2 * dot(v, normal)));
    const mirrored: Copy = {
      mirrored: true,
      point: (p) => add(operation.planePoint, reflectVector(sub(p, operation.planePoint))),
      vector: reflectVector,
    };
    return operation.includeOriginal === false ? [mirrored] : [IDENTITY, mirrored];
  }
}

function rectangularCopies(
  operation: Extract<FlangePatternOperation, { kind: 'rectangular' }>,
  refusals: string[],
): Copy[] {
  {
    if (!isVec(operation.direction) || length(operation.direction) <= 1e-12) {
      refusals.push('rectangular direction is zero or not finite');
      return [];
    }
    const dir1 = unit(operation.direction);
    const steps1 = axisStep(
      'rectangular',
      operation.count,
      operation.spacingMm,
      operation.extentMm,
      refusals,
    );
    let dir2: Vec3 = [0, 0, 0];
    let steps2 = [0];
    if (operation.secondCount !== undefined || operation.secondDirection !== undefined) {
      if (!isVec(operation.secondDirection) || length(operation.secondDirection) <= 1e-12) {
        refusals.push('rectangular secondDirection is zero or not finite');
        return [];
      }
      dir2 = unit(operation.secondDirection);
      if (length(cross(dir1, dir2)) <= 1e-9) {
        refusals.push('rectangular directions are parallel');
        return [];
      }
      steps2 = axisStep(
        'rectangular second',
        operation.secondCount ?? 1,
        operation.secondSpacingMm,
        operation.secondExtentMm,
        refusals,
      );
    }
    const copies: Copy[] = [];
    for (const s2 of steps2) {
      for (const s1 of steps1) {
        const offset = add(scale(dir1, s1), scale(dir2, s2));
        copies.push({
          mirrored: false,
          point: (p) => add(p, offset),
          vector: (v) => v,
        });
      }
    }
    return copies;
  }
}

function circularCopies(
  operation: Extract<FlangePatternOperation, { kind: 'circular' }>,
  refusals: string[],
): Copy[] {
  if (
    !isVec(operation.axisPoint) ||
    !isVec(operation.axisDirection) ||
    length(operation.axisDirection) <= 1e-12
  ) {
    refusals.push('circular axis point/direction is zero or not finite');
    return [];
  }
  if (
    !finite(operation.count) ||
    !Number.isInteger(operation.count) ||
    operation.count < 1 ||
    operation.count > 100
  ) {
    refusals.push('circular count must be an integer in 1..100');
    return [];
  }
  const total = operation.totalAngleDeg ?? 360;
  if (!finite(total) || total === 0 || Math.abs(total) > 360) {
    refusals.push('circular totalAngleDeg must be in -360..360 excluding 0');
    return [];
  }
  const axis = unit(operation.axisDirection);
  const step =
    Math.abs(total) >= 360
      ? total / operation.count
      : operation.count > 1
        ? total / (operation.count - 1)
        : 0;
  return Array.from({ length: operation.count }, (_, i) => {
    const angle = (i * step * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotate = (v: Vec3): Vec3 =>
      add(add(scale(v, cos), scale(cross(axis, v), sin)), scale(axis, dot(axis, v) * (1 - cos)));
    return {
      mirrored: false,
      point: (p: Vec3) => add(operation.axisPoint, rotate(sub(p, operation.axisPoint))),
      vector: rotate,
    };
  });
}

function buildCopies(operation: FlangePatternOperation, refusals: string[]): Copy[] {
  if (operation.kind === 'mirror') return mirrorCopies(operation, refusals);
  if (operation.kind === 'rectangular') return rectangularCopies(operation, refusals);
  return circularCopies(operation, refusals);
}

interface PreparedFlange {
  descriptor: CadFlangeDescriptor;
  edgeDirection: Vec3;
  outward: Vec3;
  legDirection: Vec3;
  bendAllowanceMm: number;
}

function prepareFlange(
  flange: CadFlangeDescriptor,
  refusals: string[],
  warnings: string[],
): PreparedFlange | null {
  const label = `flange ${flange?.id || '(unnamed)'}`;
  if (!flange || typeof flange.id !== 'string' || flange.id.length === 0) {
    refusals.push('every flange needs a non-empty id');
    return null;
  }
  if (!isVec(flange.edgeStart) || !isVec(flange.edgeEnd) || !isVec(flange.outward)) {
    refusals.push(`${label}: edge/outward must be finite vectors`);
    return null;
  }
  const edge = sub(flange.edgeEnd, flange.edgeStart);
  const edgeLength = length(edge);
  if (edgeLength <= 1e-9) {
    refusals.push(`${label}: bend line has zero length`);
    return null;
  }
  if (length(flange.outward) <= 1e-12) {
    refusals.push(`${label}: outward direction is zero`);
    return null;
  }
  const edgeDirection = unit(edge);
  const outwardRaw = unit(flange.outward);
  const alongEdge = dot(outwardRaw, edgeDirection);
  if (Math.abs(alongEdge) >= 1 - 1e-9) {
    refusals.push(`${label}: outward direction is parallel to the bend line`);
    return null;
  }
  if (Math.abs(alongEdge) > 1e-9) {
    warnings.push(`${label}: outward projected perpendicular to the bend line`);
  }
  const outward = unit(sub(outwardRaw, scale(edgeDirection, alongEdge)));
  if (!finite(flange.bendAngleDeg) || flange.bendAngleDeg <= 0 || flange.bendAngleDeg > 180) {
    refusals.push(`${label}: bendAngleDeg must be in (0, 180]`);
    return null;
  }
  if (!finite(flange.bendRadiusMm) || flange.bendRadiusMm < 0) {
    refusals.push(`${label}: bendRadiusMm must be >= 0`);
    return null;
  }
  if (!finite(flange.flangeLengthMm) || flange.flangeLengthMm <= 0) {
    refusals.push(`${label}: flangeLengthMm must be > 0`);
    return null;
  }
  const thickness = flange.thicknessMm ?? 0;
  if (!finite(thickness) || thickness < 0) {
    refusals.push(`${label}: thicknessMm must be >= 0`);
    return null;
  }
  const kFactor = flange.kFactor ?? FLANGE_PATTERN_DEFAULT_K_FACTOR;
  if (!finite(kFactor) || kFactor < 0 || kFactor > 1) {
    refusals.push(`${label}: kFactor must be in 0..1`);
    return null;
  }
  if (flange.relief !== undefined) {
    const relief = flange.relief;
    if (!FLANGE_RELIEF_SHAPES.includes(relief.shape)) {
      refusals.push(`${label}: unknown relief shape ${String(relief.shape)}`);
      return null;
    }
    if (
      !finite(relief.widthMm) ||
      relief.widthMm <= 0 ||
      !finite(relief.depthMm) ||
      relief.depthMm <= 0
    ) {
      refusals.push(`${label}: relief width/depth must be > 0`);
      return null;
    }
    if (relief.widthMm >= edgeLength) {
      refusals.push(`${label}: relief width meets or exceeds the bend-line length`);
      return null;
    }
  }
  const angleRad = (flange.bendAngleDeg * Math.PI) / 180;
  const normal = cross(edgeDirection, outward);
  const legDirection = add(scale(outward, Math.cos(angleRad)), scale(normal, Math.sin(angleRad)));
  return {
    descriptor: flange,
    edgeDirection,
    outward,
    legDirection,
    bendAllowanceMm: angleRad * (flange.bendRadiusMm + kFactor * thickness),
  };
}

export function resolveFlangePattern(input: FlangePatternInput): ResolvedFlangePattern {
  const refusals: string[] = [];
  const warnings: string[] = [];
  const operation = input?.operation;
  const kind = (operation?.kind ?? 'rectangular') as FlangePatternOperationKind;
  if (!operation || !FLANGE_PATTERN_OPERATIONS.includes(kind)) {
    refusals.push(`unknown flange pattern operation ${String(operation?.kind)}`);
  }
  const flanges = Array.isArray(input?.flanges) ? input.flanges : [];
  if (flanges.length === 0) refusals.push('at least one flange is required');
  if (flanges.length > FLANGE_PATTERN_MAX_FLANGES) {
    refusals.push(`at most ${FLANGE_PATTERN_MAX_FLANGES} flanges per operation`);
  }
  const seen = new Set<string>();
  for (const flange of flanges) {
    if (flange?.id && seen.has(flange.id)) refusals.push(`duplicate flange id ${flange.id}`);
    if (flange?.id) seen.add(flange.id);
  }
  const prepared = flanges
    .map((flange) => prepareFlange(flange, refusals, warnings))
    .filter((entry): entry is PreparedFlange => entry !== null);
  const copies = refusals.length === 0 ? buildCopies(operation, refusals) : [];
  const total = prepared.length * copies.length;
  if (total > FLANGE_PATTERN_MAX_INSTANCES) {
    refusals.push(`${total} instances exceeds the ${FLANGE_PATTERN_MAX_INSTANCES} instance cap`);
  }
  const suppressed = new Set<number>();
  for (const index of input?.suppressedInstances ?? []) {
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      refusals.push(`suppressed instance ${String(index)} is out of range`);
    } else if (copies[0] !== undefined && !copies[0].mirrored && index < prepared.length) {
      warnings.push(`original instance ${index} cannot be suppressed; kept`);
    } else {
      suppressed.add(index);
    }
  }
  if (refusals.length > 0) {
    return { ok: false, operation: kind, instances: [], placedCount: 0, refusals, warnings };
  }
  if (prepared.some((entry) => entry.descriptor.thicknessMm === undefined)) {
    warnings.push('thicknessMm absent on some flanges; bend allowance uses radius only');
  }
  const instances: ResolvedFlangeInstance[] = [];
  copies.forEach((copy, copyIndex) => {
    for (const entry of prepared) {
      const flange = entry.descriptor;
      const edgeStart = copy.point(flange.edgeStart);
      const edgeEnd = copy.point(flange.edgeEnd);
      const legDirection = unit(copy.vector(entry.legDirection));
      const reliefSide = flange.relief?.side ?? 'both';
      instances.push({
        index: instances.length,
        sourceId: flange.id,
        copy: copyIndex,
        mirrored: copy.mirrored,
        suppressed: suppressed.has(instances.length),
        edgeStart: roundVec(edgeStart),
        edgeEnd: roundVec(edgeEnd),
        edgeDirection: roundVec(unit(copy.vector(entry.edgeDirection))),
        outward: roundVec(unit(copy.vector(entry.outward))),
        legDirection: roundVec(legDirection),
        tipStart: roundVec(add(edgeStart, scale(legDirection, flange.flangeLengthMm))),
        tipEnd: roundVec(add(edgeEnd, scale(legDirection, flange.flangeLengthMm))),
        bendAngleDeg: flange.bendAngleDeg,
        bendRadiusMm: flange.bendRadiusMm,
        flangeLengthMm: flange.flangeLengthMm,
        bendAllowanceMm: round6(entry.bendAllowanceMm),
        developedLengthMm: round6(flange.flangeLengthMm + entry.bendAllowanceMm),
        relief: flange.relief
          ? {
              ...flange.relief,
              side: copy.mirrored
                ? reliefSide === 'left'
                  ? 'right'
                  : reliefSide === 'right'
                    ? 'left'
                    : 'both'
                : reliefSide,
            }
          : null,
      });
    }
  });
  return {
    ok: true,
    operation: kind,
    instances,
    placedCount: instances.filter((instance) => !instance.suppressed).length,
    refusals,
    warnings,
  };
}
