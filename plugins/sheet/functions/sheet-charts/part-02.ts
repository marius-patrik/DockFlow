import type { SheetWorkbook } from '../sheet-model';
import { computeTrendline } from './compute-trendline';
import { findChart } from './find-chart';
import { fmt } from './fmt';
import { isNumber } from './is-number';
import { isPercentStacked } from './is-percent-stacked';
import { isStacked } from './is-stacked';
import { niceAxis } from './nice-axis';
import { paletteColors } from './palette-colors';
import { parseRange } from './parse-range';
import type { ChartData, ChartSeriesData } from './part-01';
import { rangeCells } from './range-cells';
import { resolveText } from './resolve-text';

export function chartData(
  workbook: SheetWorkbook,
  input: { chartId: string },
): { chart: ChartData } {
  const { sheet, chart } = findChart(workbook, input.chartId);
  const visibleSeries = chart.series.filter((s) => !s.hidden);
  const rawSeries = visibleSeries.map((series) => {
    const range = parseRange(series.valuesRef, 'values');
    const cells = rangeCells(sheet, range).flat();
    const positions: { row: number; column: number }[] = [];
    for (let r = range.startRow; r <= range.endRow; r++)
      for (let c = range.startColumn; c <= range.endColumn; c++)
        positions.push({ row: r, column: c });
    return { series, cells, positions };
  });
  const pointCount = Math.max(...rawSeries.map((s) => s.cells.length), 0);
  // Hidden rows/columns drop their category unless showHiddenData.
  const keep: boolean[] = Array.from({ length: pointCount }, (_, i) => {
    if (chart.showHiddenData) return true;
    return rawSeries.every(({ positions }) => {
      const pos = positions[i];
      if (!pos) return true;
      return !sheet.rowData[String(pos.row)]?.hd && !sheet.columnData[String(pos.column)]?.hd;
    });
  });
  const categoriesRef = visibleSeries[0]?.categoriesRef ?? chart.categoriesRef;
  let categories: string[] = [];
  if (categoriesRef) {
    const range = parseRange(categoriesRef, 'categories');
    categories = rangeCells(sheet, range)
      .flat()
      .map((v) => (v === null ? '' : String(v)));
  }
  while (categories.length < pointCount) categories.push(String(categories.length + 1));
  categories = categories.slice(0, pointCount).filter((_, i) => keep[i]);

  const colors = paletteColors(workbook, chart, Math.max(visibleSeries.length, pointCount));
  const seriesData: ChartSeriesData[] = rawSeries.map(({ series, cells }, seriesIndex) => {
    let values: (number | null)[] = Array.from({ length: pointCount }, (_, i) => {
      const value = cells[i];
      if (isNumber(value)) return value;
      return chart.emptyCells === 'zero' ? 0 : null;
    }).filter((_, i) => keep[i]);
    if (chart.emptyCells === 'span') {
      // Span: connect across blanks by linear interpolation (line/area).
      const known = values
        .map((v, i) => (v === null ? null : { i, v }))
        .filter((p): p is { i: number; v: number } => p !== null);
      values = values.map((v, i) => {
        if (v !== null) return v;
        const before = [...known].reverse().find((p) => p.i < i);
        const after = known.find((p) => p.i > i);
        if (before && after)
          return before.v + ((after.v - before.v) * (i - before.i)) / (after.i - before.i);
        return before?.v ?? after?.v ?? null;
      });
    }
    const numeric = values.filter(isNumber);
    const mean = numeric.length ? numeric.reduce((a, b) => a + b, 0) / numeric.length : 0;
    const sd =
      numeric.length > 1
        ? Math.sqrt(numeric.reduce((a, b) => a + (b - mean) ** 2, 0) / (numeric.length - 1))
        : 0;
    const fixedError =
      chart.errorBars.kind === 'fixed'
        ? chart.errorBars.value
        : chart.errorBars.kind === 'standardDeviation'
          ? sd * (chart.errorBars.value || 1)
          : chart.errorBars.kind === 'standardError'
            ? numeric.length
              ? sd / Math.sqrt(numeric.length)
              : 0
            : undefined;
    return {
      name: resolveText(sheet, series.nameRef, series.name) ?? `Series ${seriesIndex + 1}`,
      color: series.color ?? (colors[seriesIndex] as string),
      pointColors:
        chart.type === 'pie' || chart.type === 'doughnut'
          ? values.map((_, i) => colors[i % colors.length] as string)
          : undefined,
      values,
      percents: values.map(() => null),
      errorBars:
        chart.errorBars.kind === 'none'
          ? undefined
          : values.map((v) =>
              v === null
                ? null
                : chart.errorBars.kind === 'percentage'
                  ? Math.abs(v) * (chart.errorBars.value / 100)
                  : (fixedError ?? 0),
            ),
      trendline: computeTrendline(chart, values),
    };
  });
  // Percents: share of the category total (percent-stacked, pie).
  const totals = categories.map((_, i) =>
    seriesData.reduce((sum, s) => sum + Math.abs(s.values[i] ?? 0), 0),
  );
  for (const series of seriesData) {
    // Pie/doughnut: share of the series total; otherwise share of
    // the category total across series (percent-stacked).
    const seriesTotal = series.values.reduce<number>((a, v) => a + Math.abs(v ?? 0), 0);
    const pieLike = chart.type === 'pie' || chart.type === 'doughnut';
    series.percents = series.values.map((v, i) => {
      const denominator = pieLike ? seriesTotal : totals[i];
      return v === null || !denominator ? null : v / denominator;
    });
  }

  // Histogram / Pareto (PLAN 88): one visible series, computed here so
  // the panel only renders columns (+ the Pareto cumulative line).
  let chartCategories = categories;
  let chartSeries = seriesData;
  const source = seriesData[0];
  if ((chart.type === 'histogram' || chart.type === 'pareto') && source) {
    if (chart.type === 'histogram') {
      const values = source.values.filter(isNumber);
      if (!values.length) {
        chartCategories = [];
        chartSeries = [
          {
            ...source,
            values: [],
            percents: [],
            errorBars: undefined,
            trendline: undefined,
            pointColors: undefined,
          },
        ];
      } else {
        const min = Math.min(...values);
        const max = Math.max(...values);
        // Excel-style automatic bins: Sturges' rule, capped for legibility.
        const binCount =
          min === max ? 1 : Math.min(20, Math.max(1, Math.ceil(Math.log2(values.length)) + 1));
        const width = min === max ? 1 : (max - min) / binCount;
        const counts = Array.from({ length: binCount }, () => 0);
        for (const value of values) {
          const bin = Math.min(binCount - 1, Math.floor((value - min) / width));
          counts[bin] = (counts[bin] as number) + 1;
        }
        chartCategories = counts.map((_, i) =>
          min === max ? fmt(min) : `${fmt(min + i * width)}–${fmt(min + (i + 1) * width)}`,
        );
        chartSeries = [
          {
            ...source,
            values: counts,
            percents: counts.map((count) => count / values.length),
            errorBars: undefined,
            trendline: undefined,
            pointColors: undefined,
          },
        ];
      }
    } else {
      const pairs = categories
        .map((category, i) => ({ category, value: source.values[i] }))
        .filter(
          (pair): pair is { category: string; value: number } =>
            isNumber(pair.value) && pair.value >= 0,
        )
        .sort((a, b) => b.value - a.value);
      const total = pairs.reduce((sum, pair) => sum + pair.value, 0);
      let cumulative = 0;
      const cumulativeValues = pairs.map((pair) => (cumulative += pair.value));
      chartCategories = pairs.map((pair) => pair.category);
      chartSeries = [
        {
          ...source,
          values: pairs.map((pair) => pair.value),
          percents: cumulativeValues.map((value) => (total ? value / total : null)),
          errorBars: undefined,
          pointColors: undefined,
          trendline: { points: cumulativeValues.map((y, x) => ({ x, y })) },
        },
      ];
    }
  }

  const allValues = chartSeries.flatMap((s) => s.values.filter(isNumber));
  let dataMin = allValues.length ? Math.min(...allValues) : 0;
  let dataMax = allValues.length ? Math.max(...allValues) : 1;
  if (isPercentStacked(chart.type)) {
    dataMin = Math.min(0, dataMin);
    dataMax = 1;
  } else if (isStacked(chart.type)) {
    const stacked = categories.map((_, i) => ({
      pos: seriesData.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0),
      neg: seriesData.reduce((a, s) => a + Math.min(0, s.values[i] ?? 0), 0),
    }));
    dataMax = Math.max(0, ...stacked.map((s) => s.pos));
    dataMin = Math.min(0, ...stacked.map((s) => s.neg));
  }
  if (chart.type === 'pareto') {
    // The cumulative line ends at the total, above the tallest bar.
    const cumulativeMax = Math.max(
      0,
      ...(chartSeries[0]?.trendline?.points.map((point) => point.y) ?? []),
    );
    dataMax = Math.max(dataMax, cumulativeMax);
  }
  if (chart.valueAxis.logScale) dataMin = Math.min(...allValues.filter((v) => v > 0), dataMax);
  const axis = niceAxis(dataMin, dataMax, chart.valueAxis);
  return {
    chart: {
      id: chart.id,
      name: chart.name,
      type: chart.type,
      title: resolveText(sheet, chart.titleRef, chart.title),
      categoryAxisTitle: chart.categoryAxisTitle,
      valueAxisTitle: chart.valueAxisTitle,
      categories: chartCategories,
      series: chartSeries,
      axis: { ...axis, logScale: chart.valueAxis.logScale, reverse: chart.valueAxis.reverse },
      legend: chart.legend,
      dataLabels: chart.dataLabels,
      gapWidth: chart.gapWidth,
      overlap: chart.overlap,
      doughnutHoleSize: chart.doughnutHoleSize,
      firstSliceAngle: chart.firstSliceAngle,
      majorGridlines: chart.majorGridlines,
      anchor: chart.anchor,
    },
  };
}
