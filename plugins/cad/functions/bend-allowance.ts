/** Neutral-axis arc length consumed by a bend. */
export function bendAllowance(
  angleDegrees: number,
  bendRadius: number,
  thickness: number,
  kFactor: number,
): number {
  return (Math.abs(angleDegrees) * Math.PI * (bendRadius + kFactor * thickness)) / 180;
}
