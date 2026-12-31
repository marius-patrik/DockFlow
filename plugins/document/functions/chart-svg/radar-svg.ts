import type { DocumentChart } from '../chart';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { clamp } from './clamp';
import { esc } from './esc';
import { num } from './num';

export function radarSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const max = Math.max(
    1,
    ...seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
  );
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 24;
  const point = (position: number, fraction: number) => {
    const angle = -Math.PI / 2 + (position / Math.max(1, cats.length)) * Math.PI * 2;
    return {
      x: cx + Math.cos(angle) * radius * fraction,
      y: cy + Math.sin(angle) * radius * fraction,
    };
  };
  const parts: string[] = [];
  for (const ring of [0.25, 0.5, 0.75, 1]) {
    const ringPoints = cats.map((_, position) => point(position, ring));
    parts.push(
      `<polygon points="${ringPoints.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="none" stroke="#ddd"/>`,
    );
  }
  cats.forEach((catIndex, position) => {
    const outer = point(position, 1.12);
    parts.push(
      `<text x="${num(outer.x)}" y="${num(outer.y + 3)}" font-size="10" text-anchor="middle" fill="#333">${esc(chart.categories[catIndex] ?? '')}</text>`,
    );
  });
  seriesList.forEach((series, seriesIndex) => {
    const colour = seriesColour(chart, chart.series.indexOf(series));
    const points = cats.map((catIndex, position) =>
      point(position, clamp((series.values[catIndex] ?? 0) / max, 0, 1)),
    );
    parts.push(
      `<polygon points="${points.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')}" fill="${colour}" fill-opacity="0.25" stroke="${colour}" stroke-width="2"/>`,
    );
    void seriesIndex;
  });
  return parts.join('');
}
