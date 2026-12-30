import type { DocumentChart } from './chart';

export function visibleCategories(chart: DocumentChart): number[] {
  return chart.categories
    .map((_, index) => index)
    .filter((index) => !chart.hiddenCategories[index]);
}
