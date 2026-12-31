import type { DocumentChart } from '../chart';

export function fillFor(chart: DocumentChart, colour: string, index: number): string {
  if (chart.styleId === 'outline') return `fill="#ffffff" stroke="${colour}" stroke-width="2"`;
  if (chart.styleId === 'polished') return `fill="url(#chart-grad-${index % 8})"`;
  if (chart.styleId === 'intense') return `fill="${colour}"`;
  return `fill="${colour}" fill-opacity="0.88"`;
}
