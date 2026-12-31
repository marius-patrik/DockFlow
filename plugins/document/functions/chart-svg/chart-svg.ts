import type { DocumentChart } from '../chart';
import { chartSchemeColours } from '../chart-scheme-colours';
import { normalizeChart } from '../normalize-chart';
import { visibleSeries } from '../visible-series';
import { cartesianSvg } from './cartesian-svg';
import { H, type Plot, W } from './chart-plot';
import { dataTableSvg } from './data-table-svg';
import { esc } from './esc';
import { funnelSvg } from './funnel-svg';
import { legendSvg } from './legend-svg';
import { mapSvg } from './map-svg';
import { pieSvg } from './pie-svg';
import { radarSvg } from './radar-svg';
import { sunburstSvg } from './sunburst-svg';
import { surfaceSvg } from './surface-svg';
import { treemapSvg } from './treemap-svg';

export function chartSvg(rawChart: DocumentChart): string {
  const chart = normalizeChart(rawChart);
  const tableHeight = chart.dataTable ? 52 + visibleSeries(chart).length * 15 : 0;
  const plot: Plot = {
    x: chart.legend === 'left' ? 128 : 56,
    y: chart.title ? (chart.legend === 'top' ? 52 : 40) : chart.legend === 'top' ? 30 : 16,
    w: W - (chart.legend === 'left' ? 128 : 56) - (chart.legend === 'right' ? 128 : 24),
    h:
      H -
      (chart.title ? 56 : 32) -
      tableHeight -
      (chart.legend === 'bottom' ? 26 : 8) -
      (chart.axisTitleX ? 16 : 0),
  };
  const defs = chartSchemeColours(chart.colourSchemeId)
    .map(
      (colour, index) =>
        `<linearGradient id="chart-grad-${index}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0.55"/></linearGradient>`,
    )
    .join('');
  let body: string;
  if (chart.typeId === 'pie' || chart.typeId === 'doughnut') body = pieSvg(chart, plot);
  else if (chart.typeId === 'radar') body = radarSvg(chart, plot);
  else if (chart.typeId === 'funnel') body = funnelSvg(chart, plot);
  else if (chart.typeId === 'treemap') body = treemapSvg(chart, plot);
  else if (chart.typeId === 'sunburst') body = sunburstSvg(chart, plot);
  else if (chart.typeId === 'surface') body = surfaceSvg(chart, plot);
  else if (chart.typeId === 'map') body = mapSvg(chart, plot);
  else body = cartesianSvg(chart, plot);
  const title = chart.title
    ? `<text x="${W / 2}" y="22" font-size="15" font-weight="600" text-anchor="middle" fill="#222">${esc(chart.title)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(chart.altText || chart.title || 'Chart')}"><defs>${defs}</defs><rect width="${W}" height="${H}" fill="#ffffff"/>${title}${body}${dataTableSvg(chart, plot)}${legendSvg(chart, plot)}</svg>`;
}
