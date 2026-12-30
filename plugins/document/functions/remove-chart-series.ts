import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

export function removeChartSeries(chart: DocumentChart, seriesIndex: number): DocumentChart {
  if (chart.series.length <= 1) return chart;
  return normalizeChart({
    ...chart,
    series: chart.series.filter((_, index) => index !== seriesIndex),
  });
}
