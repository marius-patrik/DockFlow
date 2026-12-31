import type { DocumentChart } from './chart';
import { finiteNumber } from './chart-finite-number';
import { normalizeChart } from './normalize-chart';

export function setChartCell(
  chart: DocumentChart,
  seriesIndex: number,
  categoryIndex: number,
  value: number,
): DocumentChart {
  const series = chart.series.map((entry, index) =>
    index === seriesIndex
      ? {
          ...entry,
          values: entry.values.map((cell, cellIndex) =>
            cellIndex === categoryIndex ? finiteNumber(value, 0) : cell,
          ),
        }
      : entry,
  );
  return normalizeChart({ ...chart, series });
}
