import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { fillFor } from './fill-for';
import { num } from './num';

export function treemapSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.max(0, series.values[catIndex] ?? 0), 0),
  );
  const grand = totals.reduce((sum, value) => sum + value, 0) || 1;
  const parts: string[] = [];
  let x = plot.x;
  cats.forEach((catIndex, position) => {
    const width = ((totals[position] ?? 0) / grand) * plot.w;
    let y = plot.y;
    seriesList.forEach((series, seriesIndex) => {
      const value = Math.max(0, series.values[catIndex] ?? 0);
      const height = totals[position] === 0 ? 0 : (value / (totals[position] ?? 0)) * plot.h;
      if (height > 0) {
        const colour =
          seriesList.length > 1
            ? seriesColour(chart, chart.series.indexOf(series))
            : categoryColour(chart, catIndex);
        parts.push(
          `<rect x="${num(x + 1)}" y="${num(y + 1)}" width="${num(Math.max(0, width - 2))}" height="${num(Math.max(0, height - 2))}" ${fillFor(chart, colour, seriesIndex)}/>`,
        );
        if (width > 44 && height > 18) {
          parts.push(
            `<text x="${num(x + width / 2)}" y="${num(y + height / 2 + 3)}" font-size="10" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex] ?? '')}</text>`,
          );
        }
      }
      y += height;
    });
    x += width;
  });
  return parts.join('');
}
