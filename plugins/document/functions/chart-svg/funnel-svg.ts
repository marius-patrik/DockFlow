import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { fillFor } from './fill-for';
import { labelText } from './label-text';
import { num } from './num';

export function funnelSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const series = visibleSeries(chart)[0];
  const values = cats.map((catIndex) => Math.max(0, series?.values[catIndex] ?? 0));
  const max = Math.max(1, ...values);
  const rowH = plot.h / Math.max(1, cats.length);
  const cx = plot.x + plot.w / 2;
  const parts: string[] = [];
  values.forEach((value, position) => {
    const topWidth = (value / max) * plot.w * 0.8;
    const next = values[position + 1] ?? value * 0.7;
    const bottomWidth = (next / max) * plot.w * 0.8;
    const y = plot.y + position * rowH;
    const colour = categoryColour(chart, cats[position] ?? 0);
    parts.push(
      `<polygon points="${num(cx - topWidth / 2)},${num(y + 2)} ${num(cx + topWidth / 2)},${num(y + 2)} ${num(cx + bottomWidth / 2)},${num(y + rowH - 2)} ${num(cx - bottomWidth / 2)},${num(y + rowH - 2)}" ${fillFor(chart, colour, position)}/>`,
      `<text x="${num(cx)}" y="${num(y + rowH / 2 + 3)}" font-size="11" text-anchor="middle" fill="#fff">${esc(chart.categories[cats[position] ?? 0] ?? '')}</text>`,
    );
    parts.push(
      labelText(
        chart,
        cx + topWidth / 2 + 8,
        y + rowH / 2 + 3,
        value,
        chart.categories[cats[position] ?? 0] ?? '',
        values[0] || 1,
        'start',
      ),
    );
  });
  return parts.join('');
}
