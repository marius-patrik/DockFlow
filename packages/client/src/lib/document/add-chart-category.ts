import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

export function addChartCategory(chart: DocumentChart): DocumentChart {
  return normalizeChart({
    ...chart,
    categories: [...chart.categories, `Category ${chart.categories.length + 1}`],
    series: chart.series.map((entry) => ({ ...entry, values: [...entry.values, 0] })),
    hiddenCategories: [...chart.hiddenCategories, false],
  });
}
