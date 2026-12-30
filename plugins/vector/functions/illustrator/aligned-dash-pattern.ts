/**
 * Scale a dash pattern so an integer number of repeats fits `runLength`
 * exactly — a dash then starts and ends at both ends of the run.
 * Odd-length patterns are doubled first (SVG semantics).
 */
export function alignedDashPattern(dash: number[], runLength: number): number[] {
  const pattern = dash.filter((d) => d > 0);
  if (pattern.length === 0 || runLength <= 0) return [];
  const even = pattern.length % 2 === 1 ? [...pattern, ...pattern] : pattern;
  const period = even.reduce((sum, d) => sum + d, 0);
  if (period <= 0) return [];
  // Fit n dashes with n-1 gaps between them so a dash sits at both ends.
  const gap = even[even.length - 1] ?? 0;
  const repeats = Math.max(1, Math.round((runLength + gap) / period));
  const scale = runLength / (period * repeats - gap);
  return even.map((d) => d * scale);
}
