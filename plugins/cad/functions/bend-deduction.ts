import { bendAllowance } from './bend-allowance';
import { bendSetback } from './bend-setback';

/** Bend deduction: 2 × setback − allowance. */
export function bendDeduction(
  angleDegrees: number,
  bendRadius: number,
  thickness: number,
  kFactor: number,
): number {
  return (
    2 * bendSetback(angleDegrees, bendRadius, thickness) -
    bendAllowance(angleDegrees, bendRadius, thickness, kFactor)
  );
}
