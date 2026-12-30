import type { DocumentChart } from '../chart';
import { chartSchemeColours } from '../chart-scheme-colours';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { labelText } from './label-text';
import { num } from './num';

export function mapSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + (series.values[catIndex] ?? 0), 0),
  );
  const min = Math.min(...totals, 0);
  const max = Math.max(...totals, 1);
  const columns = Math.ceil(Math.sqrt(cats.length * (plot.w / Math.max(1, plot.h))));
  const rows = Math.ceil(cats.length / Math.max(1, columns));
  const cellW = plot.w / Math.max(1, columns);
  const cellH = plot.h / Math.max(1, rows);
  const colours = chartSchemeColours(chart.colourSchemeId);
  const parts: string[] = [];
  cats.forEach((catIndex, position) => {
    const col = position % columns;
    const row = Math.floor(position / columns);
    const fraction = max === min ? 0.5 : ((totals[position] ?? 0) - min) / (max - min);
    const colour = colours[Math.min(colours.length - 1, Math.floor(fraction * colours.length))];
    const x = plot.x + col * cellW;
    const y = plot.y + row * cellH;
    parts.push(
      `<rect x="${num(x + 2)}" y="${num(y + 2)}" width="${num(cellW - 4)}" height="${num(cellH - 4)}" rx="6" fill="${colour}" fill-opacity="${num(0.35 + fraction * 0.65)}"/>`,
      `<text x="${num(x + cellW / 2)}" y="${num(y + cellH / 2)}" font-size="11" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex] ?? '')}</text>`,
    );
    parts.push(
      labelText(
        chart,
        x + cellW / 2,
        y + cellH / 2 + 14,
        totals[position] ?? 0,
        chart.categories[catIndex] ?? '',
        max,
      ),
    );
  });
  return parts.join('');
}
