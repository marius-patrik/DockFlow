import { type DocumentChart, SAMPLE_CATEGORIES, SAMPLE_SERIES } from './chart';
import { normalizeChart } from './normalize-chart';

export function defaultChart(typeId: string): DocumentChart {
  const stock = typeId === 'stock';
  return normalizeChart({
    typeId,
    title: 'Chart Title',
    categories: SAMPLE_CATEGORIES,
    series: stock
      ? [
          { name: 'Open', values: [10, 12, 11, 13] },
          { name: 'High', values: [13, 14, 13, 15] },
          { name: 'Low', values: [9, 11, 10, 12] },
          { name: 'Close', values: [12, 11, 13, 14] },
        ]
      : SAMPLE_SERIES,
    legend: 'bottom',
    gridlines: true,
  });
}
