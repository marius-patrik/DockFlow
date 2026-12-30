import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

export function addChartSeries(chart: DocumentChart): DocumentChart {
  return normalizeChart({
    ...chart,
    series: [
      ...chart.series,
      {
        id: `series-${chart.series.length + 1}-${chart.categories.length}`,
        name: `Series ${chart.series.length + 1}`,
        values: chart.categories.map(() => 0),
      },
    ],
  });
}
