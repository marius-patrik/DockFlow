/**
 * Sketch smooth (G2) / curvature constraint engine (Fusion parity §3,
 * .agents/notes/requirements/fusion360.md "Smooth (G2 curvature
 * continuity, spline joins)" and "Curvature constraint (equal curvature
 * at join)"). Pure: each side of a join is described by the parametric
 * end state of its curve — endpoint, first derivative and second
 * derivative with respect to the curve parameter (for a cubic Bézier
 * end P0..P3 these are P3, 3(P3-P2), 6(P3-2P2+P1) at the far end, and
 * P0, 3(P1-P0), 6(P2-2P1+P0) at the near end). Signed curvature is
 * κ = cross(d1, d2) / |d1|³, so a straight end has κ = 0 and the sign
 * names the side the curve bends toward. The report classifies the
 * join G0/G1/G2 under caller tolerances and solves the right side's
 * corrected second derivative that makes curvature equal while keeping
 * its endpoint, tangent direction, parametric speed and tangential
 * acceleration — the adjustment a smooth constraint applies. Applying
 * it to stored entities / dragging in the canvas is the caller's job.
 */
import type { SketchPoint } from './sketch-geometry';

export interface CurveEnd {
  point: SketchPoint;
  /** First derivative dP/dt at the end; direction is travel direction. */
  derivative: SketchPoint;
  /** Second derivative d²P/dt² at the end. */
  secondDerivative: SketchPoint;
}

export interface CurvatureJoinInput {
  left: CurveEnd;
  right: CurveEnd;
  /** Endpoint gap at or below this counts as coincident. Default 1e-4. */
  positionTolerance?: number | undefined;
  /** Directed tangent angle at or below this counts as G1. Default 0.1°. */
  angleToleranceDeg?: number | undefined;
  /** Absolute curvature difference floor, 1/unit. Default 1e-6. */
  curvatureTolerance?: number | undefined;
  /** Relative curvature difference allowance. Default 0.001 (0.1%). */
  curvatureRelativeTolerance?: number | undefined;
}

export type JoinContinuity = 'disconnected' | 'g0' | 'g1' | 'g2';

export interface CurvatureJoinReport {
  continuity: JoinContinuity;
  /** True exactly when the join is G2 (the smooth constraint holds). */
  smooth: boolean;
  positionGap: number;
  /** Directed angle between travel tangents, degrees 0..180. */
  tangentAngleDeg: number;
  curvatureLeft: number;
  curvatureRight: number;
  /** curvatureRight − curvatureLeft, signed. */
  curvatureDelta: number;
  /** 1/|κ| per side; null for a (near-)straight end. */
  radiusLeft: number | null;
  radiusRight: number | null;
  /**
   * Right second derivative rewritten so its curvature equals the left
   * side's, tangential component preserved. Re-reporting with it (and
   * a coincident, tangent-aligned right end) yields G2.
   */
  correctedRightSecondDerivative: SketchPoint;
  diagnostics: string[];
}

const cross = (a: SketchPoint, b: SketchPoint) => a[0] * b[1] - a[1] * b[0];
const dot = (a: SketchPoint, b: SketchPoint) => a[0] * b[0] + a[1] * b[1];
const len = (a: SketchPoint) => Math.hypot(a[0], a[1]);
const round9 = (value: number) => Math.round(value * 1e9) / 1e9;

function assertEnd(end: CurveEnd, side: string): void {
  for (const [name, vector] of [
    ['point', end.point],
    ['derivative', end.derivative],
    ['secondDerivative', end.secondDerivative],
  ] as const) {
    if (!Number.isFinite(vector[0]) || !Number.isFinite(vector[1])) {
      throw new RangeError(`curvature join: ${side} ${name} must be finite`);
    }
  }
  if (len(end.derivative) === 0) {
    throw new RangeError(`curvature join: ${side} derivative must be non-zero`);
  }
}

/** Signed curvature κ = cross(d1, d2) / |d1|³ of one curve end. */
export function curvatureOf(end: CurveEnd): number {
  assertEnd(end, 'curve end');
  const speed = len(end.derivative);
  return cross(end.derivative, end.secondDerivative) / speed ** 3;
}

export function curvatureJoinReport(input: CurvatureJoinInput): CurvatureJoinReport {
  assertEnd(input.left, 'left');
  assertEnd(input.right, 'right');
  const positionTolerance = input.positionTolerance ?? 1e-4;
  const angleToleranceDeg = input.angleToleranceDeg ?? 0.1;
  const curvatureTolerance = input.curvatureTolerance ?? 1e-6;
  const curvatureRelativeTolerance = input.curvatureRelativeTolerance ?? 0.001;
  for (const [name, value] of [
    ['positionTolerance', positionTolerance],
    ['angleToleranceDeg', angleToleranceDeg],
    ['curvatureTolerance', curvatureTolerance],
    ['curvatureRelativeTolerance', curvatureRelativeTolerance],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`curvature join: ${name} must be a finite non-negative number`);
    }
  }

  const { left, right } = input;
  const positionGap = len([right.point[0] - left.point[0], right.point[1] - left.point[1]]);
  const cosAngle =
    dot(left.derivative, right.derivative) / (len(left.derivative) * len(right.derivative));
  const tangentAngleDeg = (Math.acos(Math.min(1, Math.max(-1, cosAngle))) * 180) / Math.PI;
  const curvatureLeft = curvatureOf(left);
  const curvatureRight = curvatureOf(right);
  const curvatureDelta = curvatureRight - curvatureLeft;
  const curvatureAllowance = Math.max(
    curvatureTolerance,
    curvatureRelativeTolerance * Math.max(Math.abs(curvatureLeft), Math.abs(curvatureRight)),
  );

  const coincident = positionGap <= positionTolerance;
  const tangentAligned = tangentAngleDeg <= angleToleranceDeg;
  const curvatureEqual = Math.abs(curvatureDelta) <= curvatureAllowance;
  const continuity: JoinContinuity = !coincident
    ? 'disconnected'
    : !tangentAligned
      ? 'g0'
      : !curvatureEqual
        ? 'g1'
        : 'g2';

  const diagnostics: string[] = [];
  if (!coincident) diagnostics.push(`endpoint gap ${round9(positionGap)} exceeds tolerance`);
  if (coincident && !tangentAligned) {
    diagnostics.push(
      tangentAngleDeg > 90
        ? 'tangents oppose each other (cusp), not a smooth join'
        : `tangent angle ${round9(tangentAngleDeg)}° exceeds tolerance`,
    );
  }
  if (coincident && tangentAligned && !curvatureEqual) {
    diagnostics.push(
      `curvature differs by ${round9(curvatureDelta)} (left ${round9(curvatureLeft)}, right ${round9(curvatureRight)})`,
    );
  }
  if (continuity === 'g2') diagnostics.push('G2 smooth: position, tangent and curvature match');

  // Decompose the right second derivative along its unit tangent t̂ and
  // left normal n̂ = perp(t̂): cross(d1, d2) = |d1| · (d2 · n̂), so the
  // normal component for target curvature κ is κ·|d1|². Keep the
  // tangential component (parametric acceleration) untouched.
  const speed = len(right.derivative);
  const tangent: SketchPoint = [right.derivative[0] / speed, right.derivative[1] / speed];
  const normal: SketchPoint = [-tangent[1], tangent[0]];
  const tangential = dot(right.secondDerivative, tangent);
  const normalComponent = curvatureLeft * speed ** 2;
  const corrected: SketchPoint = [
    tangent[0] * tangential + normal[0] * normalComponent,
    tangent[1] * tangential + normal[1] * normalComponent,
  ];

  const radius = (curvature: number) =>
    Math.abs(curvature) <= curvatureTolerance ? null : round9(1 / Math.abs(curvature));

  return {
    continuity,
    smooth: continuity === 'g2',
    positionGap: round9(positionGap),
    tangentAngleDeg: round9(tangentAngleDeg),
    curvatureLeft: round9(curvatureLeft),
    curvatureRight: round9(curvatureRight),
    curvatureDelta: round9(curvatureDelta),
    radiusLeft: radius(curvatureLeft),
    radiusRight: radius(curvatureRight),
    correctedRightSecondDerivative: [round9(corrected[0]), round9(corrected[1])],
    diagnostics,
  };
}
