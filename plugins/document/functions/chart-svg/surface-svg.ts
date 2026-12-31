import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { num } from './num';

export function surfaceSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const max = Math.max(
    1,
    ...seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
  );
  const cols = Math.max(1, cats.length - 1);
  const rows = Math.max(1, seriesList.length - 1);
  const cellW = (plot.w * 0.72) / cols;
  const cellH = (plot.h * 0.34) / rows;
  const originX = plot.x + plot.w * 0.08;
  const originY = plot.y + plot.h * 0.42;
  const project = (col: number, row: number, value: number) => ({
    x: originX + col * cellW + row * cellW * 0.45,
    y: originY + row * cellH - (value / max) * plot.h * 0.38 + col * cellH * 0.18,
  });
  const parts: string[] = [];
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let col = 0; col < cols; col += 1) {
      const corners = [
        project(col, row, seriesList[row]?.values[cats[col] ?? 0] ?? 0),
        project(col + 1, row, seriesList[row]?.values[cats[col + 1] ?? 0] ?? 0),
        project(col + 1, row + 1, seriesList[row + 1]?.values[cats[col + 1] ?? 0] ?? 0),
        project(col, row + 1, seriesList[row + 1]?.values[cats[col] ?? 0] ?? 0),
      ];
      const avg =
        ((seriesList[row]?.values[cats[col] ?? 0] ?? 0) +
          (seriesList[row + 1]?.values[cats[col + 1] ?? 0] ?? 0)) /
        2;
      const colour = categoryColour(chart, Math.min(7, Math.floor((avg / max) * 8)));
      parts.push(
        `<polygon points="${corners.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="${colour}" fill-opacity="0.85" stroke="#fff" stroke-width="0.7"/>`,
      );
    }
  }
  return parts.join('');
}
