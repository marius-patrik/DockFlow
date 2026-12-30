import type { DocumentChart } from '../chart';
import { num } from './num';

export function errorBar(
  chart: DocumentChart,
  x: number,
  yTop: number,
  yBottom: number,
  colour: string,
): string {
  if (chart.errorBarsPercent <= 0) return '';
  return `<path d="M ${num(x - 4)} ${num(yTop)} H ${num(x + 4)} M ${num(x)} ${num(yTop)} V ${num(yBottom)} M ${num(x - 4)} ${num(yBottom)} H ${num(x + 4)}" stroke="${colour}" stroke-width="1.2" fill="none"/>`;
}
