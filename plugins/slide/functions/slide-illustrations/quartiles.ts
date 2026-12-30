export function quartiles(values: number[]): {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
} {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return { min: 0, q1: 0, median: 0, q3: 0, max: 0 };
  const at = (frac: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(frac * sorted.length))];
  return {
    min: sorted[0] ?? 0,
    q1: at(0.25) ?? 0,
    median: at(0.5) ?? 0,
    q3: at(0.75) ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
  };
}
