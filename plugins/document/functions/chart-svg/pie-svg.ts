import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { fillFor } from './fill-for';
import { labelText } from './label-text';
import { num } from './num';

export function pieSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const series = visibleSeries(chart)[0];
  const values = cats.map((catIndex) => Math.max(0, series?.values[catIndex] ?? 0));
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  const radius = Math.min(plot.w, plot.h) / 2 - 8;
  const inner = chart.typeId === 'doughnut' ? radius * 0.55 : 0;
  const parts: string[] = [];
  let angle = -Math.PI / 2;
  values.forEach((value, position) => {
    const sweep = (value / total) * Math.PI * 2;
    const mid = angle + sweep / 2;
    const explosion = ((series?.explosion ?? 0) / 100) * 30;
    const ox = Math.cos(mid) * explosion;
    const oy = Math.sin(mid) * explosion;
    const x1 = cx + ox + Math.cos(angle) * radius;
    const y1 = cy + oy + Math.sin(angle) * radius;
    const x2 = cx + ox + Math.cos(angle + sweep) * radius;
    const y2 = cy + oy + Math.sin(angle + sweep) * radius;
    const large = sweep > Math.PI ? 1 : 0;
    const colour = categoryColour(chart, cats[position] ?? 0);
    if (inner > 0) {
      const ix1 = cx + ox + Math.cos(angle) * inner;
      const iy1 = cy + oy + Math.sin(angle) * inner;
      const ix2 = cx + ox + Math.cos(angle + sweep) * inner;
      const iy2 = cy + oy + Math.sin(angle + sweep) * inner;
      parts.push(
        `<path d="M ${num(x1)} ${num(y1)} A ${num(radius)} ${num(radius)} 0 ${large} 1 ${num(x2)} ${num(y2)} L ${num(ix2)} ${num(iy2)} A ${num(inner)} ${num(inner)} 0 ${large} 0 ${num(ix1)} ${num(iy1)} Z" ${fillFor(chart, colour, position)}/>`,
      );
    } else if (sweep >= Math.PI * 2 - 0.001) {
      parts.push(
        `<circle cx="${num(cx + ox)}" cy="${num(cy + oy)}" r="${num(radius)}" ${fillFor(chart, colour, position)}/>`,
      );
    } else {
      parts.push(
        `<path d="M ${num(cx + ox)} ${num(cy + oy)} L ${num(x1)} ${num(y1)} A ${num(radius)} ${num(radius)} 0 ${large} 1 ${num(x2)} ${num(y2)} Z" ${fillFor(chart, colour, position)}/>`,
      );
    }
    const labelRadius = inner > 0 ? (radius + inner) / 2 : radius * 0.65;
    parts.push(
      labelText(
        chart,
        cx + ox + Math.cos(mid) * labelRadius,
        cy + oy + Math.sin(mid) * labelRadius + 3,
        value,
        chart.categories[cats[position] ?? 0] ?? '',
        total,
      ),
    );
    angle += sweep;
  });
  return parts.join('');
}
