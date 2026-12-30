import type { DocumentChart } from '../chart';
import { formatChartNumber } from '../format-chart-number';
import type { Plot } from './chart-plot';
import { esc } from './esc';
import { num } from './num';

export function axesSvg(
  chart: DocumentChart,
  plot: Plot,
  ticks: number[],
  scale: (value: number) => number,
  categoryLabels: { x: number; label: string }[],
  horizontal = false,
): string {
  const parts: string[] = [];
  for (const tick of ticks) {
    const pos = scale(tick);
    if (horizontal) {
      if (chart.gridlines)
        parts.push(
          `<line x1="${num(pos)}" y1="${plot.y}" x2="${num(pos)}" y2="${plot.y + plot.h}" stroke="#e3e3e3"/>`,
        );
      parts.push(
        `<text x="${num(pos)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    } else {
      if (chart.gridlines)
        parts.push(
          `<line x1="${plot.x}" y1="${num(pos)}" x2="${plot.x + plot.w}" y2="${num(pos)}" stroke="#e3e3e3"/>`,
        );
      parts.push(
        `<text x="${plot.x - 6}" y="${num(pos + 3)}" font-size="10" text-anchor="end" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    }
  }
  parts.push(
    `<line x1="${plot.x}" y1="${plot.y + plot.h}" x2="${plot.x + plot.w}" y2="${plot.y + plot.h}" stroke="#999"/>`,
  );
  if (!horizontal) {
    parts.push(
      `<line x1="${plot.x}" y1="${plot.y}" x2="${plot.x}" y2="${plot.y + plot.h}" stroke="#999"/>`,
    );
    for (const entry of categoryLabels) {
      parts.push(
        `<text x="${num(entry.x)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#333">${esc(entry.label)}</text>`,
      );
    }
  }
  if (chart.axisTitleX) {
    parts.push(
      `<text x="${plot.x + plot.w / 2}" y="${plot.y + plot.h + 30}" font-size="11" text-anchor="middle" fill="#333">${esc(chart.axisTitleX)}</text>`,
    );
  }
  if (chart.axisTitleY) {
    parts.push(
      `<text x="14" y="${plot.y + plot.h / 2}" font-size="11" text-anchor="middle" fill="#333" transform="rotate(-90 14 ${plot.y + plot.h / 2})">${esc(chart.axisTitleY)}</text>`,
    );
  }
  return parts.join('');
}
