import type { DocumentChart } from './chart';
import { chartSchemeColours } from './chart-scheme-colours';

export function seriesColour(chart: DocumentChart, seriesIndex: number): string {
  const explicit = chart.series[seriesIndex]?.colour;
  if (explicit) return explicit;
  const colours = chartSchemeColours(chart.colourSchemeId);
  return colours[seriesIndex % colours.length] ?? '';
}
