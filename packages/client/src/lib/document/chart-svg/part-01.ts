/** Part 1 of 2 — split from ../chart-svg.ts; entry re-exports all parts. */
import {
  axisTicks,
  boxStats,
  type ChartSeries,
  categoryColour,
  type DocumentChart,
  formatChartNumber,
  histogramBins,
  seriesColour,
  trendlineValues,
  visibleCategories,
  visibleSeries,
} from '../chart';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* ---- SVG rendering ---- */

export const W = 640;
export const H = 400;

export function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function num(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export interface Plot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function fillFor(chart: DocumentChart, colour: string, index: number): string {
  if (chart.styleId === 'outline') return `fill="#ffffff" stroke="${colour}" stroke-width="2"`;
  if (chart.styleId === 'polished') return `fill="url(#chart-grad-${index % 8})"`;
  if (chart.styleId === 'intense') return `fill="${colour}"`;
  return `fill="${colour}" fill-opacity="0.88"`;
}

export function labelText(
  chart: DocumentChart,
  x: number,
  y: number,
  value: number,
  category: string,
  total: number,
  anchor = 'middle',
): string {
  if (chart.dataLabels === 'none') return '';
  const content =
    chart.dataLabels === 'percent'
      ? `${total === 0 ? 0 : Math.round((value / total) * 100)}%`
      : chart.dataLabels === 'category'
        ? category
        : formatChartNumber(value, chart.numberFormat);
  return `<text x="${num(x)}" y="${num(y)}" font-size="10" text-anchor="${anchor}" fill="#333">${esc(content)}</text>`;
}

export function errorBar(
  chart: DocumentChart,
  x: number,
  yTop: number,
  yBottom: number,
  colour: string,
): string {
  if (chart.errorBarsPercent <= 0) return '';
  return `<path d="M ${num(x - 4)} ${num(yTop)} H ${num(x + 4)} M ${num(x)} ${num(yTop)} V ${num(yBottom)} M ${num(x - 4)} ${num(yBottom)} H ${num(x + 4)}" stroke="${colour}" stroke-width="1.2" fill="none"/>`;
}

export function domainFor(
  chart: DocumentChart,
  values: number[],
  includeZero: boolean,
): [number, number] {
  let min = Math.min(...values, includeZero ? 0 : Number.POSITIVE_INFINITY);
  let max = Math.max(...values, includeZero ? 0 : Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = 1;
  if (chart.valueMin !== null) min = chart.valueMin;
  if (chart.valueMax !== null) max = chart.valueMax;
  if (min === max) max = min + 1;
  return [min, max];
}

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

export function smoothPath(points: { x: number; y: number }[], smoothing: boolean): string {
  if (points.length === 0) return '';
  if (!smoothing || points.length < 3) {
    return points
      .map((point, index) => `${index === 0 ? 'M' : 'L'} ${num(point.x)} ${num(point.y)}`)
      .join(' ');
  }
  let path = `M ${num(points[0]!.x)} ${num(points[0]!.y)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const prev = points[Math.max(0, index - 1)]!;
    const current = points[index]!;
    const next = points[index + 1]!;
    const after = points[Math.min(points.length - 1, index + 2)]!;
    const c1x = current.x + (next.x - prev.x) / 6;
    const c1y = current.y + (next.y - prev.y) / 6;
    const c2x = next.x - (after.x - current.x) / 6;
    const c2y = next.y - (after.y - current.y) / 6;
    path += ` C ${num(c1x)} ${num(c1y)}, ${num(c2x)} ${num(c2y)}, ${num(next.x)} ${num(next.y)}`;
  }
  return path;
}

export function cartesianSvg(chart: DocumentChart, plot: Plot): string {
  const cats = visibleCategories(chart);
  const seriesList = visibleSeries(chart);
  const type = chart.typeId;
  const horizontal = type.startsWith('bar');
  const stacked = type.includes('stacked') || type.includes('percent');
  const percent = type.includes('percent');
  const totals = cats.map((catIndex) =>
    seriesList.reduce((sum, series) => sum + Math.abs(series.values[catIndex] ?? 0), 0),
  );
  const chartValue = (series: ChartSeries, catIndex: number, position: number) => {
    const raw = series.values[catIndex] ?? 0;
    return percent ? (totals[position] === 0 ? 0 : raw / (totals[position] ?? 0)) : raw;
  };
  const allValues: number[] = [];
  if (type === 'histogram') {
    const bins = histogramBins(
      seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
    );
    allValues.push(...bins.map((bin) => bin.count));
  } else if (type === 'box-whisker') {
    for (const series of seriesList) {
      const stats = boxStats(cats.map((c) => series.values[c] ?? 0));
      allValues.push(stats.min, stats.max);
    }
  } else if (type === 'waterfall') {
    let running = 0;
    for (const catIndex of cats) {
      running += seriesList[0]?.values[catIndex] ?? 0;
      allValues.push(running);
    }
  } else if (stacked) {
    cats.forEach((catIndex, position) => {
      allValues.push(
        percent ? 1 : seriesList.reduce((sum, series) => sum + (series.values[catIndex] ?? 0), 0),
      );
      void position;
    });
  } else {
    for (const series of seriesList) {
      if (type === 'combo' && series.axis === 'secondary') continue;
      for (const catIndex of cats) allValues.push(series.values[catIndex] ?? 0);
    }
  }
  const [min, max] = domainFor(chart, allValues, type !== 'box-whisker' && type !== 'stock');
  const ticks = axisTicks(min, max, chart.majorUnit);
  const scaleY = (value: number) => plot.y + plot.h - ((value - min) / (max - min)) * plot.h;
  const scaleX = (value: number) => plot.x + ((value - min) / (max - min)) * plot.w;
  const band = (horizontal ? plot.h : plot.w) / Math.max(1, cats.length);
  const centre = (position: number) => (horizontal ? plot.y : plot.x) + band * (position + 0.5);
  const parts: string[] = [
    axesSvg(
      chart,
      plot,
      ticks,
      horizontal ? scaleX : scaleY,
      cats.map((catIndex, position) => ({
        x: centre(position),
        label: chart.categories[catIndex] ?? '',
      })),
      horizontal,
    ),
  ];
  if (horizontal) {
    cats.forEach((catIndex, position) => {
      parts.push(
        `<text x="${plot.x - 6}" y="${num(centre(position) + 3)}" font-size="10" text-anchor="end" fill="#333">${esc(chart.categories[catIndex] ?? '')}</text>`,
      );
    });
  }
  const zeroY = scaleY(clamp(0, min, max));
  const zeroX = scaleX(clamp(0, min, max));

  if (type === 'histogram') {
    const bins = histogramBins(
      seriesList.flatMap((series) => cats.map((c) => series.values[c] ?? 0)),
    );
    const binBand = plot.w / Math.max(1, bins.length);
    bins.forEach((bin, index) => {
      const x = plot.x + index * binBand;
      const y = scaleY(bin.count);
      parts.push(
        `<rect x="${num(x + 1)}" y="${num(y)}" width="${num(binBand - 2)}" height="${num(zeroY - y)}" ${fillFor(chart, seriesColour(chart, 0), 0)}/>`,
      );
      parts.push(
        `<text x="${num(x + binBand / 2)}" y="${plot.y + plot.h + 14}" font-size="9" text-anchor="middle" fill="#333">${esc(formatChartNumber(bin.from, chart.numberFormat))}</text>`,
      );
      parts.push(labelText(chart, x + binBand / 2, y - 4, bin.count, '', bins.length));
    });
    return parts.join('');
  }

  if (type === 'box-whisker') {
    const boxBand = plot.w / Math.max(1, seriesList.length);
    seriesList.forEach((series, seriesIndex) => {
      const stats = boxStats(cats.map((c) => series.values[c] ?? 0));
      const cx = plot.x + boxBand * (seriesIndex + 0.5);
      const half = Math.min(40, boxBand * 0.3);
      const colour = seriesColour(chart, chart.series.indexOf(series));
      parts.push(
        `<line x1="${num(cx)}" y1="${num(scaleY(stats.min))}" x2="${num(cx)}" y2="${num(scaleY(stats.max))}" stroke="${colour}"/>`,
        `<rect x="${num(cx - half)}" y="${num(scaleY(stats.q3))}" width="${num(half * 2)}" height="${num(Math.max(1, scaleY(stats.q1) - scaleY(stats.q3)))}" ${fillFor(chart, colour, seriesIndex)}/>`,
        `<line x1="${num(cx - half)}" y1="${num(scaleY(stats.median))}" x2="${num(cx + half)}" y2="${num(scaleY(stats.median))}" stroke="#333" stroke-width="1.5"/>`,
        `<text x="${num(cx)}" y="${plot.y + plot.h + 14}" font-size="10" text-anchor="middle" fill="#333">${esc(series.name)}</text>`,
      );
    });
    return parts.join('');
  }

  if (type === 'waterfall') {
    const series = seriesList[0];
    let running = 0;
    cats.forEach((catIndex, position) => {
      const value = series?.values[catIndex] ?? 0;
      const from = running;
      running += value;
      const y1 = scaleY(Math.max(from, running));
      const y2 = scaleY(Math.min(from, running));
      const width = band * 0.6;
      const colour = value >= 0 ? seriesColour(chart, 0) : '#c00000';
      parts.push(
        `<rect x="${num(centre(position) - width / 2)}" y="${num(y1)}" width="${num(width)}" height="${num(Math.max(1, y2 - y1))}" ${fillFor(chart, colour, 0)}/>`,
      );
      if (position > 0) {
        parts.push(
          `<line x1="${num(centre(position - 1) + width / 2)}" y1="${num(scaleY(from))}" x2="${num(centre(position) - width / 2)}" y2="${num(scaleY(from))}" stroke="#999" stroke-dasharray="3 3"/>`,
        );
      }
      parts.push(
        labelText(
          chart,
          centre(position),
          y1 - 4,
          value,
          chart.categories[catIndex] ?? '',
          running,
        ),
      );
    });
    return parts.join('');
  }

  if (type === 'stock' && seriesList.length >= 4) {
    const [open, high, low, close] = seriesList;
    cats.forEach((catIndex, position) => {
      const cx = centre(position);
      const up = (close!.values[catIndex] ?? 0) >= (open!.values[catIndex] ?? 0);
      const colour = up ? '#548235' : '#c00000';
      const width = Math.min(24, band * 0.5);
      parts.push(
        `<line x1="${num(cx)}" y1="${num(scaleY(high!.values[catIndex] ?? 0))}" x2="${num(cx)}" y2="${num(scaleY(low!.values[catIndex] ?? 0))}" stroke="${colour}"/>`,
        `<rect x="${num(cx - width / 2)}" y="${num(scaleY(Math.max(open!.values[catIndex] ?? 0, close!.values[catIndex] ?? 0)))}" width="${num(width)}" height="${num(Math.max(1, Math.abs(scaleY(open!.values[catIndex] ?? 0) - scaleY(close!.values[catIndex] ?? 0))))}" fill="${colour}"/>`,
      );
    });
    return parts.join('');
  }

  const isBarFamily = type.startsWith('column') || type.startsWith('bar') || type === 'combo';
  if (isBarFamily) {
    const columnSeries =
      type === 'combo' ? seriesList.filter((series) => series.kind === 'column') : seriesList;
    const gapFactor = 100 / (100 + chart.gapWidthPercent);
    cats.forEach((catIndex, position) => {
      let stackBase = 0;
      columnSeries.forEach((series, seriesPosition) => {
        const value = chartValue(series, catIndex, position);
        const colour = seriesColour(chart, chart.series.indexOf(series));
        const overlapShift = stacked
          ? 0
          : ((seriesPosition - (columnSeries.length - 1) / 2) *
              (1 - chart.overlapPercent / 100) *
              band *
              gapFactor) /
            Math.max(1, columnSeries.length);
        const thickness = stacked
          ? band * gapFactor * 0.8
          : (band * gapFactor * 0.8) / Math.max(1, columnSeries.length);
        if (horizontal) {
          const from = stacked ? stackBase : 0;
          const x1 = scaleX(Math.min(from, from + value));
          const x2 = scaleX(Math.max(from, from + value));
          const y = centre(position) + overlapShift - thickness / 2;
          parts.push(
            `<rect x="${num(x1)}" y="${num(y)}" width="${num(Math.max(1, x2 - x1))}" height="${num(thickness)}" ${fillFor(chart, colour, seriesPosition)}/>`,
          );
          parts.push(
            labelText(
              chart,
              x2 + 4,
              y + thickness / 2 + 3,
              series.values[catIndex] ?? 0,
              chart.categories[catIndex] ?? '',
              totals[position] ?? 0,
              'start',
            ),
          );
        } else {
          const from = stacked ? stackBase : 0;
          const y1 = scaleY(Math.max(from, from + value));
          const y2 = scaleY(Math.min(from, from + value));
          const x = centre(position) + overlapShift - thickness / 2;
          parts.push(
            `<rect x="${num(x)}" y="${num(y1)}" width="${num(thickness)}" height="${num(Math.max(1, y2 - y1))}" ${fillFor(chart, colour, seriesPosition)}/>`,
          );
          const err = Math.abs(value) * (chart.errorBarsPercent / 100);
          parts.push(
            errorBar(
              chart,
              x + thickness / 2,
              scaleY(from + value + err),
              scaleY(from + value - err),
              colour,
            ),
          );
          parts.push(
            labelText(
              chart,
              x + thickness / 2,
              y1 - 4,
              series.values[catIndex] ?? 0,
              chart.categories[catIndex] ?? '',
              totals[position] ?? 0,
            ),
          );
        }
        if (stacked) stackBase += value;
      });
    });
  }

  const lineSeries =
    type === 'combo'
      ? seriesList.filter((series) => series.kind === 'line')
      : type.startsWith('line') ||
          type.startsWith('area') ||
          type === 'scatter' ||
          type === 'bubble'
        ? seriesList
        : [];
  const secondaryValues = lineSeries
    .filter((series) => series.axis === 'secondary')
    .flatMap((series) => cats.map((c) => series.values[c] ?? 0));
  const [secMin, secMax] =
    secondaryValues.length > 0 ? domainFor(chart, secondaryValues, true) : [min, max];
  if (secondaryValues.length > 0) {
    for (const tick of axisTicks(secMin, secMax, null)) {
      const y = plot.y + plot.h - ((tick - secMin) / (secMax - secMin)) * plot.h;
      parts.push(
        `<text x="${plot.x + plot.w + 6}" y="${num(y + 3)}" font-size="10" fill="#555">${esc(formatChartNumber(tick, chart.numberFormat))}</text>`,
      );
    }
  }
  const scaleFor = (series: ChartSeries) =>
    series.axis === 'secondary'
      ? (value: number) => plot.y + plot.h - ((value - secMin) / (secMax - secMin)) * plot.h
      : scaleY;

  lineSeries.forEach((series, seriesPosition) => {
    const colour = seriesColour(chart, chart.series.indexOf(series));
    const scale = scaleFor(series);
    const points = cats.map((catIndex, position) => {
      const rawX = Number(chart.categories[catIndex]);
      const x =
        type === 'scatter' || type === 'bubble'
          ? plot.x +
            ((Number.isFinite(rawX) ? rawX : position) / Math.max(1, cats.length - 1 || 1)) *
              (Number.isFinite(rawX)
                ? plot.w /
                  Math.max(1, Math.max(...cats.map((c) => Number(chart.categories[c]) || 0)))
                : plot.w)
          : centre(position);
      return { x, y: scale(chartValue(series, catIndex, position)), catIndex, position };
    });
    if (type.startsWith('area')) {
      const base = stacked
        ? cats.map((catIndex, position) => {
            const below = seriesList
              .slice(0, seriesPosition)
              .reduce((sum, entry) => sum + chartValue(entry, catIndex, position), 0);
            return { x: centre(position), y: scale(below) };
          })
        : points.map((point) => ({ x: point.x, y: zeroY }));
      const top = stacked
        ? cats.map((catIndex, position) => {
            const upto = seriesList
              .slice(0, seriesPosition + 1)
              .reduce((sum, entry) => sum + chartValue(entry, catIndex, position), 0);
            return { x: centre(position), y: scale(upto) };
          })
        : points;
      const areaPath = `${smoothPath(top, series.smoothing)} ${[...base]
        .reverse()
        .map((point) => `L ${num(point.x)} ${num(point.y)}`)
        .join(' ')} Z`;
      parts.push(
        `<path d="${areaPath}" ${fillFor(chart, colour, seriesPosition)} fill-opacity="0.55"/>`,
      );
    } else if (type === 'scatter' || type === 'bubble') {
      for (const point of points) {
        const radius =
          type === 'bubble'
            ? clamp(Math.sqrt(Math.abs(series.values[point.catIndex] ?? 0)) * 4, 3, 26)
            : 4;
        parts.push(
          `<circle cx="${num(point.x)}" cy="${num(point.y)}" r="${num(radius)}" ${fillFor(chart, colour, seriesPosition)} fill-opacity="0.7"/>`,
        );
        parts.push(
          labelText(
            chart,
            point.x,
            point.y - radius - 3,
            series.values[point.catIndex] ?? 0,
            chart.categories[point.catIndex] ?? '',
            totals[point.position] ?? 0,
          ),
        );
      }
    } else {
      parts.push(
        `<path d="${smoothPath(points, series.smoothing)}" fill="none" stroke="${colour}" stroke-width="2.5"/>`,
      );
      if (type === 'line-markers' || type === 'combo') {
        for (const point of points) {
          parts.push(
            `<circle cx="${num(point.x)}" cy="${num(point.y)}" r="3.5" fill="${colour}"/>`,
          );
        }
      }
      for (const point of points) {
        const err = Math.abs(series.values[point.catIndex] ?? 0) * (chart.errorBarsPercent / 100);
        parts.push(
          errorBar(
            chart,
            point.x,
            scale((series.values[point.catIndex] ?? 0) + err),
            scale((series.values[point.catIndex] ?? 0) - err),
            colour,
          ),
        );
        parts.push(
          labelText(
            chart,
            point.x,
            point.y - 7,
            series.values[point.catIndex] ?? 0,
            chart.categories[point.catIndex] ?? '',
            totals[point.position] ?? 0,
          ),
        );
      }
    }
    void zeroX;
  });

  if (chart.trendline !== 'none' && seriesList.length > 0 && !horizontal) {
    const first = seriesList[0]!;
    const values = cats.map((catIndex) => first.values[catIndex] ?? 0);
    const trend = trendlineValues(chart, values);
    const points = trend.map((value, position) => ({ x: centre(position), y: scaleY(value) }));
    parts.push(
      `<path d="${smoothPath(points, false)}" fill="none" stroke="#333" stroke-width="1.8" stroke-dasharray="6 4"/>`,
    );
  }
  return parts.join('');
}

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
