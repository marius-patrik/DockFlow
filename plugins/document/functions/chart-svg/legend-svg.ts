import type { DocumentChart } from '../chart';
import { H, type Plot, W } from './chart-plot';
import { esc } from './esc';
import { legendEntries } from './legend-entries';
import { num } from './num';

export function legendSvg(chart: DocumentChart, plot: Plot): string {
  if (chart.legend === 'none') return '';
  const entries = legendEntries(chart);
  const parts: string[] = [];
  entries.forEach((entry, index) => {
    let x = plot.x;
    let y = plot.y;
    if (chart.legend === 'bottom') {
      x = plot.x + index * 130;
      y = H - 18;
    } else if (chart.legend === 'top') {
      x = plot.x + index * 130;
      y = 34;
    } else if (chart.legend === 'right') {
      x = W - 118;
      y = plot.y + index * 20;
    } else {
      x = 8;
      y = plot.y + index * 20;
    }
    parts.push(
      `<rect x="${num(x)}" y="${num(y - 9)}" width="11" height="11" fill="${entry.colour}"/>`,
      `<text x="${num(x + 15)}" y="${num(y)}" font-size="11" fill="#333">${esc(entry.label)}</text>`,
    );
  });
  return parts.join('');
}
