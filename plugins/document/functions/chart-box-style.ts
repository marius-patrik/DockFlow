import type { DocumentChart } from './chart';

export function chartBoxStyle(chart: DocumentChart): string {
  return `width:${chart.widthCm}cm;max-width:100%;height:${chart.heightCm}cm;margin:0.2cm auto;`;
}
