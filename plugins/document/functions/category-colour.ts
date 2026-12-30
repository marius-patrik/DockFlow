import type { DocumentChart } from './chart';
import { chartSchemeColours } from './chart-scheme-colours';

export function categoryColour(chart: DocumentChart, categoryIndex: number): string {
  const colours = chartSchemeColours(chart.colourSchemeId);
  return colours[categoryIndex % colours.length] ?? '';
}
