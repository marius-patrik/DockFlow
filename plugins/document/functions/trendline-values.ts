import type { DocumentChart } from './chart';
import { linearRegression } from './linear-regression';
import { movingAverage } from './moving-average';

export function trendlineValues(chart: DocumentChart, values: number[]): number[] {
  if (chart.trendline === 'linear') {
    const { slope, intercept } = linearRegression(values);
    return values.map((_, index) => intercept + slope * index);
  }
  if (chart.trendline === 'moving-average') return movingAverage(values);
  return [];
}
