import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

export function removeChartCategory(chart: DocumentChart, categoryIndex: number): DocumentChart {
  if (chart.categories.length <= 1) return chart;
  return normalizeChart({
    ...chart,
    categories: chart.categories.filter((_, index) => index !== categoryIndex),
    series: chart.series.map((entry) => ({
      ...entry,
      values: entry.values.filter((_, index) => index !== categoryIndex),
    })),
    hiddenCategories: chart.hiddenCategories.filter((_, index) => index !== categoryIndex),
  });
}
