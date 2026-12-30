import type { DocumentChart } from './chart';
import { chartDataToText } from './chart-data-to-text';

export function chartToText(chart: DocumentChart): string {
  return [chart.title || 'Chart', chartDataToText(chart)].join('\n');
}
