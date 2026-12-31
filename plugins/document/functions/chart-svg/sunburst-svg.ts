import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { fillFor } from './fill-for';
import { num } from './num';

export function sunburstSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.max(0, series.values[catIndex] ?? 0), 0),
  );
  const grand = totals.reduce((sum, value) => sum + value, 0) || 1;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 8;
  const ring = (
    start: number,
    sweep: number,
    inner: number,
    outer: number,
    colour: string,
    index: number,
  ) => {
    const x1 = cx + Math.cos(start) * outer;
    const y1 = cy + Math.sin(start) * outer;
    const x2 = cx + Math.cos(start + sweep) * outer;
    const y2 = cy + Math.sin(start + sweep) * outer;
    const ix1 = cx + Math.cos(start) * inner;
    const iy1 = cy + Math.sin(start) * inner;
    const ix2 = cx + Math.cos(start + sweep) * inner;
    const iy2 = cy + Math.sin(start + sweep) * inner;
    const large = sweep > Math.PI ? 1 : 0;
    return `<path d="M ${num(x1)} ${num(y1)} A ${num(outer)} ${num(outer)} 0 ${large} 1 ${num(x2)} ${num(y2)} L ${num(ix2)} ${num(iy2)} A ${num(inner)} ${num(inner)} 0 ${large} 0 ${num(ix1)} ${num(iy1)} Z" ${fillFor(chart, colour, index)}/>`;
  };
  const parts: string[] = [];
  let angle = -Math.PI / 2;
  cats.forEach((catIndex, position) => {
    const sweep = ((totals[position] ?? 0) / grand) * Math.PI * 2;
    parts.push(
      ring(angle, sweep, radius * 0.3, radius * 0.62, categoryColour(chart, catIndex), position),
    );
    let innerAngle = angle;
    seriesList.forEach((series, seriesIndex) => {
      const value = Math.max(0, series.values[catIndex] ?? 0);
      const seriesSweep = totals[position] === 0 ? 0 : (value / (totals[position] ?? 0)) * sweep;
      if (seriesSweep > 0.001) {
        parts.push(
          ring(
            innerAngle,
            seriesSweep,
            radius * 0.64,
            radius,
            seriesColour(chart, chart.series.indexOf(series)),
            seriesIndex,
          ),
        );
      }
      innerAngle += seriesSweep;
    });
    const mid = angle + sweep / 2;
    parts.push(
      `<text x="${num(cx + Math.cos(mid) * radius * 0.46)}" y="${num(cy + Math.sin(mid) * radius * 0.46 + 3)}" font-size="10" text-anchor="middle" fill="#fff">${esc(chart.categories[catIndex] ?? '')}</text>`,
    );
    angle += sweep;
  });
  return parts.join('');
}
