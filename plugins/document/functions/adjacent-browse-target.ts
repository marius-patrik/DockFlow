export function adjacentBrowseTarget(
  targets: number[],
  currentIndex: number,
  direction: -1 | 1,
): number | null {
  if (!targets.length) return null;
  if (direction === 1) return targets.find((t) => t > currentIndex) ?? targets[0] ?? null;
  return (
    [...targets].reverse().find((t) => t < currentIndex) ?? targets[targets.length - 1] ?? null
  );
}
