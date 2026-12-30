import type { SheetChartType } from '../sheet-model';

export function chartFamily(type: SheetChartType): string {
  if (type.startsWith('column')) return 'column';
  if (type.startsWith('bar')) return 'bar';
  if (type.startsWith('line')) return 'line';
  if (type.startsWith('area')) return 'area';
  if (type.startsWith('scatter')) return 'scatter';
  // Histogram bins and Pareto bars render as columns; chartData
  // computes bins / sorted cumulative values server-side.
  if (type === 'histogram' || type === 'pareto') return 'column';
  return type;
}
