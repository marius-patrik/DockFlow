import type { DocumentChart } from './chart';

export function chartDataToText(chart: DocumentChart): string {
  const header = ['', ...chart.series.map((series) => series.name)].join('\t');
  const rows = chart.categories.map((category, categoryIndex) =>
    [category, ...chart.series.map((series) => String(series.values[categoryIndex] ?? 0))].join(
      '\t',
    ),
  );
  return [header, ...rows].join('\n');
}
