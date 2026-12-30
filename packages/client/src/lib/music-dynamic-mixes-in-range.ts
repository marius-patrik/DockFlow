export function inRange(
  value: number | null | undefined,
  [low, high]: [number, number],
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (value >= low && value <= high) return 1;
  const distance = value < low ? low - value : value - high;
  return Math.max(0, 1 - distance / Math.max(1, high - low));
}
