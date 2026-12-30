/** Part 2 of 2 — split from ../chart-svg.ts; entry re-exports all parts. */

import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { chartSchemeColours } from '../chart-scheme-colours';
import { formatChartNumber } from '../format-chart-number';
import { normalizeChart } from '../normalize-chart';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import type { Plot } from './chart-plot';
import { H, W } from './chart-plot';
import { esc } from './esc';
import { fillFor } from './fill-for';
import { labelText } from './label-text';
import { num } from './num';
import { cartesianSvg } from './part-01';
import { pieSvg } from './pie-svg';
import { radarSvg } from './radar-svg';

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

export function legendEntries(chart: DocumentChart): { label: string; colour: string }[] {
  if (['pie', 'doughnut', 'funnel', 'treemap', 'sunburst', 'map'].includes(chart.typeId)) {
    return visibleCategories(chart).map((catIndex) => ({
      label: chart.categories[catIndex] ?? '',
      colour: categoryColour(chart, catIndex),
    }));
  }
  return visibleSeries(chart).map((series) => ({
    label: series.name,
    colour: seriesColour(chart, chart.series.indexOf(series)),
  }));
}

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

export function chartSvg(rawChart: DocumentChart): string {
  const chart = normalizeChart(rawChart);
  const tableHeight = chart.dataTable ? 52 + visibleSeries(chart).length * 15 : 0;
  const plot: Plot = {
    x: chart.legend === 'left' ? 128 : 56,
    y: chart.title ? (chart.legend === 'top' ? 52 : 40) : chart.legend === 'top' ? 30 : 16,
    w: W - (chart.legend === 'left' ? 128 : 56) - (chart.legend === 'right' ? 128 : 24),
    h:
      H -
      (chart.title ? 56 : 32) -
      tableHeight -
      (chart.legend === 'bottom' ? 26 : 8) -
      (chart.axisTitleX ? 16 : 0),
  };
  const defs = chartSchemeColours(chart.colourSchemeId)
    .map(
      (colour, index) =>
        `<linearGradient id="chart-grad-${index}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0.55"/></linearGradient>`,
    )
    .join('');
  let body: string;
  if (chart.typeId === 'pie' || chart.typeId === 'doughnut') body = pieSvg(chart, plot);
  else if (chart.typeId === 'radar') body = radarSvg(chart, plot);
  else if (chart.typeId === 'funnel') body = funnelSvg(chart, plot);
  else if (chart.typeId === 'treemap') body = treemapSvg(chart, plot);
  else if (chart.typeId === 'sunburst') body = sunburstSvg(chart, plot);
  else if (chart.typeId === 'surface') body = surfaceSvg(chart, plot);
  else if (chart.typeId === 'map') body = mapSvg(chart, plot);
  else body = cartesianSvg(chart, plot);
  const title = chart.title
    ? `<text x="${W / 2}" y="22" font-size="15" font-weight="600" text-anchor="middle" fill="#222">${esc(chart.title)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(chart.altText || chart.title || 'Chart')}"><defs>${defs}</defs><rect width="${W}" height="${H}" fill="#ffffff"/>${title}${body}${dataTableSvg(chart, plot)}${legendSvg(chart, plot)}</svg>`;
}
