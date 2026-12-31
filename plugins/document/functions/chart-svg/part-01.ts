import { axisTicks } from '../axis-ticks';
import { boxStats } from '../box-stats';
import type { ChartSeries, DocumentChart } from '../chart';
import { formatChartNumber } from '../format-chart-number';
import { histogramBins } from '../histogram-bins';
import { seriesColour } from '../series-colour';
import { trendlineValues } from '../trendline-values';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';
import { axesSvg } from './axes-svg';
import type { Plot } from './chart-plot';
import { clamp } from './clamp';
import { domainFor } from './domain-for';
import { errorBar } from './error-bar';
import { esc } from './esc';
import { fillFor } from './fill-for';
import { labelText } from './label-text';
import { num } from './num';
import { smoothPath } from './smooth-path';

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
export type { Plot } from './chart-plot';
export { esc } from './esc';
export { fillFor } from './fill-for';
export { H } from './chart-plot';
export { labelText } from './label-text';
export { num } from './num';
export { pieSvg } from './pie-svg';
export { radarSvg } from './radar-svg';
export { W } from './chart-plot';
