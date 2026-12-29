/**
 * Sketch inferencing guides (Fusion parity §3, PLAN 70,
 * .agents/notes/requirements/fusion360.md "Inferencing lines:
 * horizontal/vertical/tangent/perpendicular guides"). Pure: given the
 * anchor point a new segment starts from, the live cursor point and
 * reference geometry already in the sketch, report every guide the
 * anchor-to-cursor line is within tolerance of, with the snapped
 * cursor point on that guide. The canvas draws the guides and applies
 * the snap; constraint inference from finished geometry lives in
 * sketch-dimensions (`inferConstraints`).
 */
import type { SketchPoint } from './sketch-geometry';

export type InferenceGuideKind =
  'horizontal' | 'vertical' | 'parallel' | 'perpendicular' | 'tangent';

export type InferenceReference =
  | { id: string; kind: 'segment'; from: SketchPoint; to: SketchPoint }
  | { id: string; kind: 'circle'; center: SketchPoint; radius: number };

export interface InferenceGuide {
  kind: InferenceGuideKind;
  /** Reference geometry the guide derives from; null for axis guides. */
  referenceId: string | null;
  /** Cursor projected onto the guide line through the anchor. */
  snapped: SketchPoint;
  /** Angular distance from the guide, degrees (0 = exactly on it). */
  deviationDeg: number;
}

export interface InferenceInput {
  anchor: SketchPoint;
  cursor: SketchPoint;
  references?: readonly InferenceReference[] | undefined;
  /** Guide capture tolerance, degrees. Default 3. */
  toleranceDeg?: number | undefined;
}

const sub = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] - b[0], a[1] - b[1]];
const dot = (a: SketchPoint, b: SketchPoint) => a[0] * b[0] + a[1] * b[1];
const len = (a: SketchPoint) => Math.hypot(a[0], a[1]);

/** Smallest angle between two undirected lines, degrees 0..90. */
function lineAngleDeg(a: SketchPoint, b: SketchPoint): number {
  const denom = len(a) * len(b);
  if (denom === 0) return 90;
  const cos = Math.min(1, Math.abs(dot(a, b)) / denom);
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Cursor projected onto the line through the anchor along `direction`. */
function projectOnto(
  anchor: SketchPoint,
  cursor: SketchPoint,
  direction: SketchPoint,
): SketchPoint {
  const denom = dot(direction, direction);
  if (denom === 0) return cursor;
  const t = dot(sub(cursor, anchor), direction) / denom;
  return [anchor[0] + direction[0] * t, anchor[1] + direction[1] * t];
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/**
 * Every guide within tolerance, tightest deviation first. A zero-length
 * anchor-to-cursor line has no direction and yields no guides.
 */
export function inferenceGuides(input: InferenceInput): InferenceGuide[] {
  const { anchor, cursor } = input;
  const tolerance = input.toleranceDeg ?? 3;
  const direction = sub(cursor, anchor);
  if (len(direction) === 0 || !(tolerance > 0)) return [];
  const guides: InferenceGuide[] = [];
  const push = (
    kind: InferenceGuideKind,
    referenceId: string | null,
    guideDirection: SketchPoint,
    deviationDeg: number,
  ) => {
    if (deviationDeg > tolerance) return;
    const snapped = projectOnto(anchor, cursor, guideDirection);
    guides.push({
      kind,
      referenceId,
      snapped: [round6(snapped[0]), round6(snapped[1])],
      deviationDeg: round6(deviationDeg),
    });
  };

  push('horizontal', null, [1, 0], lineAngleDeg(direction, [1, 0]));
  push('vertical', null, [0, 1], lineAngleDeg(direction, [0, 1]));

  for (const reference of input.references ?? []) {
    if (reference.kind === 'segment') {
      const refDirection = sub(reference.to, reference.from);
      if (len(refDirection) === 0) continue;
      const parallelDeviation = lineAngleDeg(direction, refDirection);
      push('parallel', reference.id, refDirection, parallelDeviation);
      const perpendicular: SketchPoint = [-refDirection[1], refDirection[0]];
      push('perpendicular', reference.id, perpendicular, lineAngleDeg(direction, perpendicular));
    } else {
      // Tangent: the anchor-to-cursor line's distance from the centre
      // equals the radius. Deviation is measured on the tangent
      // direction at the closest point on the line.
      if (!(reference.radius > 0)) continue;
      const toCenter = sub(reference.center, anchor);
      const along = dot(toCenter, direction) / dot(direction, direction);
      const closest: SketchPoint = [
        anchor[0] + direction[0] * along,
        anchor[1] + direction[1] * along,
      ];
      const distance = len(sub(reference.center, closest));
      const radial = sub(closest, reference.center);
      if (len(radial) === 0) continue;
      // Angular slack equivalent to the radial miss at cursor range.
      const miss = Math.abs(distance - reference.radius);
      const deviationDeg = (Math.atan2(miss, Math.max(len(direction), 1e-9)) * 180) / Math.PI;
      const tangentDirection: SketchPoint = [-radial[1], radial[0]];
      push('tangent', reference.id, tangentDirection, deviationDeg);
    }
  }

  return guides.sort((a, b) => a.deviationDeg - b.deviationDeg);
}
