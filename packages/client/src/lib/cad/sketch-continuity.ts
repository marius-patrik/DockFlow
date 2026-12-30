/**
 * Sketch tangent / smooth (G2) / curvature continuity (Fusion parity
 * §3, .agents/notes/requirements/fusion360.md "Tangent (endpoint
 * tangent, curve-curve tangent)", "Smooth (G2 curvature continuity,
 * spline joins)", "Curvature constraint (equal curvature at join)").
 * Pure: given two sketch entities, measure the join between them.
 *
 * Two modes. Endpoint mode (both entities have endpoints: line/arc)
 * takes the closest endpoint pair as the join and reports the gap,
 * the tangent-direction deviation across the join (travel direction
 * into the join along `a`, out of it along `b`, so flipped entities
 * still measure correctly), each side's signed curvature at the join
 * (line = 0, arc = ±1/r, sign by turn direction) and the resulting
 * continuity class: disconnected / G0 (coincident only) / G1
 * (tangent) / G2 (tangent with equal signed curvature). Curve-curve
 * mode (either entity is a circle, or an arc against a circle)
 * reports the tangency residual in mm — zero is tangent — for
 * line–circle and circle–circle pairs, classifying circle–circle
 * tangency as external or internal (one circle inside the other,
 * which the solver's external-only residual cannot express).
 *
 * Residuals are solver-ready (zero = satisfied); tolerances are
 * parameters, never baked into callers. Degenerate geometry
 * (zero-length line, collinear arc points, non-positive radius,
 * non-finite coordinates) is refused by name instead of measured.
 */
import type { CadSketchEntity } from '../cad-types';
import type { SketchPoint } from './sketch-geometry';

export interface SketchContinuityInput {
  a: CadSketchEntity;
  b: CadSketchEntity;
  /** Endpoint gap at or below this counts as coincident, mm. Default 0.001. */
  gapTolerance?: number | undefined;
  /** Tangent deviation at or below this counts as tangent, degrees. Default 0.5. */
  tangentToleranceDeg?: number | undefined;
  /** Curvature difference at or below this counts as equal, 1/mm. Default 0.0001. */
  curvatureTolerance?: number | undefined;
}

export interface SketchContinuitySatisfied {
  coincident: boolean;
  tangent: boolean;
  /** G2: tangent and equal signed curvature at the join. */
  smooth: boolean;
  /** Equal curvature at the join, regardless of tangent state. */
  curvature: boolean;
}

export type SketchContinuityResult =
  | {
      ok: true;
      mode: 'endpoint';
      join: {
        aEnd: 'start' | 'end';
        bEnd: 'start' | 'end';
        aPoint: SketchPoint;
        bPoint: SketchPoint;
        gap: number;
      };
      tangentDeviationDeg: number;
      curvatureA: number;
      curvatureB: number;
      continuity: 'disconnected' | 'G0' | 'G1' | 'G2';
      satisfied: SketchContinuitySatisfied;
      residuals: { gap: number; tangentSin: number; curvatureDifference: number };
    }
  | {
      ok: true;
      mode: 'curve-curve';
      classification: 'external' | 'internal' | 'line-circle';
      centreDistance: number | null;
      /** Signed mm to the nearest tangency branch; zero is tangent. */
      tangentResidual: number;
      curvatureA: number;
      curvatureB: number;
      satisfied: SketchContinuitySatisfied;
      residuals: { tangent: number; curvatureDifference: number };
    }
  | { ok: false; reason: string };

const sub = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] - b[0], a[1] - b[1]];
const dot = (a: SketchPoint, b: SketchPoint) => a[0] * b[0] + a[1] * b[1];
const cross = (a: SketchPoint, b: SketchPoint) => a[0] * b[1] - a[1] * b[0];
const len = (a: SketchPoint) => Math.hypot(a[0], a[1]);
const unit = (a: SketchPoint): SketchPoint => {
  const length = len(a) || 1;
  return [a[0] / length, a[1] / length];
};
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const round9 = (value: number) => Math.round(value * 1e9) / 1e9;

type RoundEntity =
  | { kind: 'line'; start: SketchPoint; end: SketchPoint }
  | {
      kind: 'arc';
      start: SketchPoint;
      mid: SketchPoint;
      end: SketchPoint;
      centre: SketchPoint;
      radius: number;
    }
  | { kind: 'circle'; centre: SketchPoint; radius: number };

/** Normalise an entity, or name why it cannot be measured. */
function normalise(entity: CadSketchEntity, label: string): RoundEntity | string {
  const finite = (...values: number[]) => values.every((value) => Number.isFinite(value));
  if (entity.type === 'line') {
    if (!finite(entity.x1, entity.y1, entity.x2, entity.y2))
      return `${label}: line coordinates are not finite`;
    const start: SketchPoint = [entity.x1, entity.y1];
    const end: SketchPoint = [entity.x2, entity.y2];
    if (len(sub(end, start)) === 0) return `${label}: zero-length line has no tangent`;
    return { kind: 'line', start, end };
  }
  if (entity.type === 'circle') {
    if (!finite(entity.cx, entity.cy, entity.r)) return `${label}: circle values are not finite`;
    if (!(entity.r > 0)) return `${label}: circle radius must be positive`;
    return { kind: 'circle', centre: [entity.cx, entity.cy], radius: entity.r };
  }
  if (!finite(entity.x1, entity.y1, entity.xm, entity.ym, entity.x2, entity.y2))
    return `${label}: arc coordinates are not finite`;
  const start: SketchPoint = [entity.x1, entity.y1];
  const mid: SketchPoint = [entity.xm, entity.ym];
  const end: SketchPoint = [entity.x2, entity.y2];
  const d =
    2 *
    (start[0] * (mid[1] - end[1]) + mid[0] * (end[1] - start[1]) + end[0] * (start[1] - mid[1]));
  if (Math.abs(d) < 1e-12) return `${label}: arc points are collinear, no circle fits`;
  const sq = (p: SketchPoint) => p[0] * p[0] + p[1] * p[1];
  const centre: SketchPoint = [
    (sq(start) * (mid[1] - end[1]) +
      sq(mid) * (end[1] - start[1]) +
      sq(end) * (start[1] - mid[1])) /
      d,
    (sq(start) * (end[0] - mid[0]) +
      sq(mid) * (start[0] - end[0]) +
      sq(end) * (mid[0] - start[0])) /
      d,
  ];
  const radius = len(sub(start, centre));
  if (!(radius > 0)) return `${label}: arc radius is not positive`;
  return { kind: 'arc', start, mid, end, centre, radius };
}

/**
 * Tangent direction and signed curvature of a line/arc at one of its
 * endpoints, oriented by travel: `into` is the direction of travel
 * arriving at the endpoint, `outOf` the direction leaving it. Signed
 * curvature is positive when the centre lies left of travel.
 */
function endpointFrame(
  entity: Extract<RoundEntity, { kind: 'line' | 'arc' }>,
  end: 'start' | 'end',
): {
  point: SketchPoint;
  into: SketchPoint;
  outOf: SketchPoint;
  curvatureInto: number;
  curvatureOutOf: number;
} {
  const point = end === 'start' ? entity.start : entity.end;
  let along: SketchPoint;
  let curvatureAlong = 0;
  if (entity.kind === 'line') {
    along = unit(sub(entity.end, entity.start));
  } else {
    const radial = unit(sub(point, entity.centre));
    // Arc orientation: signed sweep start -> mid -> end about the centre.
    const sweep =
      cross(sub(entity.start, entity.centre), sub(entity.mid, entity.centre)) +
      cross(sub(entity.mid, entity.centre), sub(entity.end, entity.centre));
    const ccw: SketchPoint = [-radial[1], radial[0]];
    along = sweep >= 0 ? ccw : [-ccw[0], -ccw[1]];
    const toCentre = unit(sub(entity.centre, point));
    const leftOfTravel: SketchPoint = [-along[1], along[0]];
    curvatureAlong = dot(toCentre, leftOfTravel) / entity.radius;
  }
  // Traversing the entity start->end arrives at `end` along `along`
  // and leaves `start` along `along`; the opposite travel directions
  // are the negation, and signed curvature flips with travel reversal.
  if (end === 'end') {
    return {
      point,
      into: along,
      outOf: [-along[0], -along[1]],
      curvatureInto: curvatureAlong,
      curvatureOutOf: -curvatureAlong,
    };
  }
  return {
    point,
    into: [-along[0], -along[1]],
    outOf: along,
    curvatureInto: -curvatureAlong,
    curvatureOutOf: curvatureAlong,
  };
}

interface Tolerances {
  gap: number;
  tangentDeg: number;
  curvature: number;
}

type EndpointEntity = Extract<RoundEntity, { kind: 'line' | 'arc' }>;
type RoundOnlyEntity = Extract<RoundEntity, { kind: 'arc' | 'circle' }>;

function endpointContinuity(
  a: EndpointEntity,
  b: EndpointEntity,
  tolerances: Tolerances,
): SketchContinuityResult {
  let best: { aEnd: 'start' | 'end'; bEnd: 'start' | 'end'; gap: number } | null = null;
  for (const aEnd of ['start', 'end'] as const) {
    for (const bEnd of ['start', 'end'] as const) {
      const gap = len(sub(a[aEnd], b[bEnd]));
      if (!best || gap < best.gap) best = { aEnd, bEnd, gap };
    }
  }
  const join = best as { aEnd: 'start' | 'end'; bEnd: 'start' | 'end'; gap: number };
  const frameA = endpointFrame(a, join.aEnd);
  const frameB = endpointFrame(b, join.bEnd);
  const tangentSin = cross(frameA.into, frameB.outOf);
  const tangentCos = Math.max(-1, Math.min(1, dot(frameA.into, frameB.outOf)));
  const tangentDeviationDeg = (Math.acos(tangentCos) * 180) / Math.PI;
  const curvatureDifference = frameB.curvatureOutOf - frameA.curvatureInto;
  const coincident = join.gap <= tolerances.gap;
  const tangent = tangentDeviationDeg <= tolerances.tangentDeg;
  const curvature = Math.abs(curvatureDifference) <= tolerances.curvature;
  const smooth = tangent && curvature;
  return {
    ok: true,
    mode: 'endpoint',
    join: {
      aEnd: join.aEnd,
      bEnd: join.bEnd,
      aPoint: [round6(frameA.point[0]), round6(frameA.point[1])],
      bPoint: [round6(frameB.point[0]), round6(frameB.point[1])],
      gap: round6(join.gap),
    },
    tangentDeviationDeg: round6(tangentDeviationDeg),
    curvatureA: round9(frameA.curvatureInto),
    curvatureB: round9(frameB.curvatureOutOf),
    continuity: !coincident ? 'disconnected' : smooth ? 'G2' : tangent ? 'G1' : 'G0',
    satisfied: { coincident, tangent, smooth, curvature },
    residuals: {
      gap: round6(join.gap),
      tangentSin: round9(tangentSin),
      curvatureDifference: round9(curvatureDifference),
    },
  };
}

function curveCurveContinuity(
  a: RoundEntity,
  b: RoundEntity,
  tolerances: Tolerances,
): SketchContinuityResult {
  const curvatureOf = (entity: RoundEntity) => (entity.kind === 'line' ? 0 : 1 / entity.radius);
  const curvatureA = curvatureOf(a);
  const curvatureB = curvatureOf(b);
  const curvatureDifference = curvatureB - curvatureA;
  const curvature = Math.abs(curvatureDifference) <= tolerances.curvature;
  const finish = (
    classification: 'external' | 'internal' | 'line-circle',
    centreDistance: number | null,
    tangentResidual: number,
  ): SketchContinuityResult => {
    const tangent = Math.abs(tangentResidual) <= tolerances.gap;
    return {
      ok: true,
      mode: 'curve-curve',
      classification,
      centreDistance: centreDistance === null ? null : round6(centreDistance),
      tangentResidual: round6(tangentResidual),
      curvatureA: round9(curvatureA),
      curvatureB: round9(curvatureB),
      satisfied: { coincident: tangent, tangent, smooth: tangent && curvature, curvature },
      residuals: {
        tangent: round6(tangentResidual),
        curvatureDifference: round9(curvatureDifference),
      },
    };
  };

  if (a.kind === 'line' || b.kind === 'line') {
    const line = a.kind === 'line' ? a : (b as Extract<RoundEntity, { kind: 'line' }>);
    const round = (a.kind === 'line' ? b : a) as RoundOnlyEntity;
    const direction = unit(sub(line.end, line.start));
    const distance = Math.abs(cross(direction, sub(round.centre, line.start)));
    return finish('line-circle', null, distance - round.radius);
  }
  const centreDistance = len(sub(b.centre, a.centre));
  const externalResidual = centreDistance - (a.radius + b.radius);
  const internalResidual = centreDistance - Math.abs(a.radius - b.radius);
  const internal = Math.abs(internalResidual) < Math.abs(externalResidual);
  return finish(
    internal ? 'internal' : 'external',
    centreDistance,
    internal ? internalResidual : externalResidual,
  );
}

export function sketchContinuity(input: SketchContinuityInput): SketchContinuityResult {
  const tolerances: Tolerances = {
    gap: input.gapTolerance ?? 0.001,
    tangentDeg: input.tangentToleranceDeg ?? 0.5,
    curvature: input.curvatureTolerance ?? 0.0001,
  };
  const a = normalise(input.a, 'a');
  if (typeof a === 'string') return { ok: false, reason: a };
  const b = normalise(input.b, 'b');
  if (typeof b === 'string') return { ok: false, reason: b };
  // Curve-curve when either entity is a circle (an arc measures as its
  // circle there); otherwise the closest endpoint pair is the join.
  if (a.kind !== 'circle' && b.kind !== 'circle') return endpointContinuity(a, b, tolerances);
  return curveCurveContinuity(a, b, tolerances);
}
