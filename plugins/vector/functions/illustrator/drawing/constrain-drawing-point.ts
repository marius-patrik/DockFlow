import { constrainAngle } from '../constrain-angle';
import type { Vec } from '../model';

/** Shift-constrained drawing honouring the constrain-angle preference. */
export function constrainDrawingPoint(
  start: Vec,
  end: Vec,
  shift: boolean,
  constrainAngleDegrees = 0,
): Vec {
  return shift ? constrainAngle(start, end, constrainAngleDegrees) : end;
}
