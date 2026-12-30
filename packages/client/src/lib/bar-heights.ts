/** Normalise values to 0..1 bar heights; all-zero input stays zero. */
export function barHeights(values: number[]): number[] {
  const max = Math.max(0, ...values);
  if (!max) return values.map(() => 0);
  return values.map((value) => Math.max(0, value) / max);
}
