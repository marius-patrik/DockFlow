/** Outside setback: tangent length from the mould-line intersection. */
export function bendSetback(angleDegrees: number, bendRadius: number, thickness: number): number {
  return (bendRadius + thickness) * Math.tan((Math.abs(angleDegrees) * Math.PI) / 360);
}
