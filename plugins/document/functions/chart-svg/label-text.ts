import type { DocumentChart } from '../chart';
import { formatChartNumber } from '../format-chart-number';
import { esc } from './esc';
import { num } from './num';

export function labelText(
  chart: DocumentChart,
  x: number,
  y: number,
  value: number,
  category: string,
  total: number,
  anchor = 'middle',
): string {
  if (chart.dataLabels === 'none') return '';
  const content =
    chart.dataLabels === 'percent'
      ? `${total === 0 ? 0 : Math.round((value / total) * 100)}%`
      : chart.dataLabels === 'category'
        ? category
        : formatChartNumber(value, chart.numberFormat);
  return `<text x="${num(x)}" y="${num(y)}" font-size="10" text-anchor="${anchor}" fill="#333">${esc(content)}</text>`;
}
