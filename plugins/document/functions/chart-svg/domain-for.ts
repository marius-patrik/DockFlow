import type { DocumentChart } from '../chart';

export function domainFor(
  chart: DocumentChart,
  values: number[],
  includeZero: boolean,
): [number, number] {
  let min = Math.min(...values, includeZero ? 0 : Number.POSITIVE_INFINITY);
  let max = Math.max(...values, includeZero ? 0 : Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = 1;
  if (chart.valueMin !== null) min = chart.valueMin;
  if (chart.valueMax !== null) max = chart.valueMax;
  if (min === max) max = min + 1;
  return [min, max];
}
