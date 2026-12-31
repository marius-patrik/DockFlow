import type { ChartSeries, DocumentChart } from './chart';

export function visibleSeries(chart: DocumentChart): ChartSeries[] {
  return chart.series.filter((series) => !series.hidden);
}
