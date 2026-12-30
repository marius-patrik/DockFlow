import type { ChartNumberFormat } from './chart';

export function formatChartNumber(value: number, format: ChartNumberFormat): string {
  if (format === '0') return String(Math.round(value));
  if (format === '0.0') return value.toFixed(1);
  if (format === '0%') return `${Math.round(value * 100)}%`;
  if (format === 'currency')
    return `€${value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
  return String(Math.round(value * 100) / 100);
}
