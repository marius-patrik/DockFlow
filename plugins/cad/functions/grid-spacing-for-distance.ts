/** Grid spacing follows zoom: 1/2/5 × 10^n near distance/20. */
export function gridSpacingForDistance(distance: number): number {
  const target = Math.max(distance, 1) / 20;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  for (const step of [1, 2, 5, 10]) {
    if (step * magnitude >= target) return step * magnitude;
  }
  return 10 * magnitude;
}
