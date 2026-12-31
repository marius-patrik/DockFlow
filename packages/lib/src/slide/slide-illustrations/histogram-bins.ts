export function histogramBins(
  values: number[],
  binCount = 5,
): Array<{ label: string; count: number }> {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = Math.max(1e-9, (max - min) / binCount);
  const bins = Array.from({ length: binCount }, (_, i) => ({
    label: `${(min + i * width).toFixed(1)}–${(min + (i + 1) * width).toFixed(1)}`,
    count: 0,
  }));
  for (const value of values) {
    const idx = Math.min(binCount - 1, Math.floor((value - min) / width));
    bins[idx]!.count += 1;
  }
  return bins;
}
