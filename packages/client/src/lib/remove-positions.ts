/** Remove tracks at the given positions (multi-select). */
export function removePositions(trackIds: number[], positions: number[]): number[] {
  const drop = new Set(positions);
  return trackIds.filter((_, index) => !drop.has(index));
}
