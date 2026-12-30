export function histogramBins(
  values: number[],
  binCount = 8,
): { from: number; to: number; count: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = max === min ? 1 : (max - min) / binCount;
  return Array.from({ length: binCount }, (_, index) => {
    const from = min + index * width;
    const to = from + width;
    const count = values.filter(
      (value) => value >= from && (index === binCount - 1 ? value <= to : value < to),
    ).length;
    return { from, to, count };
  });
}
