/** Cox–de Boor basis for one parameter value. */
export function bsplineBasis(knots: number[], degree: number, count: number, u: number): number[] {
  let basis = new Array<number>(count).fill(0);
  // Degree 0: the span containing u (last span owns the right end).
  let span = count - 1;
  for (let i = 0; i < count; i++) {
    if (u >= (knots[i] as number) && u < (knots[i + 1] as number)) {
      span = i;
      break;
    }
  }
  basis[span] = 1;
  for (let d = 1; d <= degree; d++) {
    const next = new Array<number>(count).fill(0);
    for (let i = 0; i < count; i++) {
      const leftDenominator = (knots[i + d] as number) - (knots[i] as number);
      const rightDenominator = (knots[i + d + 1] as number) - (knots[i + 1] as number);
      let value = 0;
      if (leftDenominator > 1e-12)
        value += ((u - (knots[i] as number)) / leftDenominator) * (basis[i] as number);
      if (rightDenominator > 1e-12 && i + 1 < count) {
        value += (((knots[i + d + 1] as number) - u) / rightDenominator) * (basis[i + 1] as number);
      }
      next[i] = value;
    }
    basis = next;
  }
  return basis;
}
