import type { DocumentChart } from '../chart';
import { formatChartNumber } from '../format-chart-number';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { num } from './num';

export function dataTableSvg(chart: DocumentChart, plot: Plot): string {
  if (!chart.dataTable) return '';
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const top = plot.y + plot.h + 34;
  const colW = plot.w / Math.max(1, cats.length + 1);
  const parts: string[] = [
    `<line x1="${plot.x}" y1="${top - 12}" x2="${plot.x + plot.w}" y2="${top - 12}" stroke="#bbb"/>`,
  ];
  cats.forEach((catIndex, position) => {
    parts.push(
      `<text x="${num(plot.x + colW * (position + 1.5))}" y="${top}" font-size="10" text-anchor="middle" fill="#333">${esc(chart.categories[catIndex] ?? '')}</text>`,
    );
  });
  seriesList.forEach((series, seriesIndex) => {
    const y = top + 16 + seriesIndex * 15;
    parts.push(
      `<rect x="${plot.x}" y="${y - 9}" width="10" height="10" fill="${seriesColour(chart, chart.series.indexOf(series))}"/>`,
      `<text x="${plot.x + 14}" y="${y}" font-size="10" fill="#333">${esc(series.name)}</text>`,
    );
    cats.forEach((catIndex, position) => {
      parts.push(
        `<text x="${num(plot.x + colW * (position + 1.5))}" y="${y}" font-size="10" text-anchor="middle" fill="#333">${esc(formatChartNumber(series.values[catIndex] ?? 0, chart.numberFormat))}</text>`,
      );
    });
  });
  return parts.join('');
}
