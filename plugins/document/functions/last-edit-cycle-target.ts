/** Shift+F5: cycle the last three edit locations, newest first. */
export function lastEditCycleTarget(
  positions: number[],
  currentIndex: number,
): { position: number; index: number } | null {
  const recent = positions.slice(-3).reverse();
  if (!recent.length) return null;
  const index = (currentIndex + 1) % recent.length;
  return { position: recent[index] as number, index };
}
