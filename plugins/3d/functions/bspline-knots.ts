/** Knot vector for a B-spline direction: clamped for endpoint
 * interpolation, uniform otherwise (cyclic wraps control points and
 * uses uniform knots). Shared by curves and surfaces. */
export function bsplineKnots(
  controlCount: number,
  degree: number,
  cyclic: boolean,
  useEndpoint: boolean,
): number[] {
  const knots: number[] = [];
  if (useEndpoint && !cyclic) {
    for (let i = 0; i <= degree; i++) knots.push(0);
    const inner = controlCount - degree - 1;
    for (let i = 1; i <= inner; i++) knots.push(i / (inner + 1));
    for (let i = 0; i <= degree; i++) knots.push(1);
  } else {
    for (let i = 0; i < controlCount + degree + 1; i++) knots.push(i / (controlCount + degree));
  }
  return knots;
}
