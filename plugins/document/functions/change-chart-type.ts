import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

export function changeChartType(chart: DocumentChart, typeId: string): DocumentChart {
  return normalizeChart({ ...chart, typeId });
}
