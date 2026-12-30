import { describe, expect, test } from 'bun:test';
import { addChartCategory } from '../../../packages/client/src/lib/document/add-chart-category';
import { addChartSeries } from '../../../packages/client/src/lib/document/add-chart-series';
import { applyChartQuickLayout } from '../../../packages/client/src/lib/document/apply-chart-quick-layout';
import { axisTicks } from '../../../packages/client/src/lib/document/axis-ticks';
import { boxStats } from '../../../packages/client/src/lib/document/box-stats';
import { changeChartType } from '../../../packages/client/src/lib/document/change-chart-type';
import { CHART_TYPES } from '../../../packages/client/src/lib/document/chart';
import { chartDataToText } from '../../../packages/client/src/lib/document/chart-data-to-text';
import { chartSvg } from '../../../packages/client/src/lib/document/chart-svg';
import { defaultChart } from '../../../packages/client/src/lib/document/default-chart';
import { formatChartNumber } from '../../../packages/client/src/lib/document/format-chart-number';
import { histogramBins } from '../../../packages/client/src/lib/document/histogram-bins';
import { linearRegression } from '../../../packages/client/src/lib/document/linear-regression';
import { movingAverage } from '../../../packages/client/src/lib/document/moving-average';
import { normalizeChart } from '../../../packages/client/src/lib/document/normalize-chart';
import { parseChartDataText } from '../../../packages/client/src/lib/document/parse-chart-data-text';
import { removeChartCategory } from '../../../packages/client/src/lib/document/remove-chart-category';
import { removeChartSeries } from '../../../packages/client/src/lib/document/remove-chart-series';
import { setChartCell } from '../../../packages/client/src/lib/document/set-chart-cell';
import { tiptapToTypst, typstToTiptap } from '../../../packages/server/src/tiptap-typst';

describe('document chart engine', () => {
  test('catalogue covers the Word chart families', () => {
    const ids = CHART_TYPES.map((entry) => entry.id);
    for (const expected of [
      'column',
      'bar',
      'line',
      'pie',
      'doughnut',
      'area',
      'scatter',
      'bubble',
      'stock',
      'surface',
      'radar',
      'treemap',
      'sunburst',
      'histogram',
      'box-whisker',
      'waterfall',
      'funnel',
      'map',
      'combo',
    ]) {
      expect(ids).toContain(expected);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every type renders deterministic SVG without NaN', () => {
    for (const entry of CHART_TYPES) {
      const svg = chartSvg(defaultChart(entry.id));
      expect(svg).toContain('<svg');
      expect(svg.match(/NaN|Infinity/g) ?? []).toEqual([]);
      expect(svg).toContain('Chart Title');
      expect(chartSvg(defaultChart(entry.id))).toBe(svg);
    }
  });

  test('normalisation repairs junk and aligns values', () => {
    const chart = normalizeChart({
      typeId: 'nope',
      categories: ['A', 'B'],
      series: [{ name: 'S', values: ['x', 2, 99], colour: 'red', explosion: 500 }],
      legend: 'sideways',
      gapWidthPercent: 9999,
    });
    expect(chart.typeId).toBe('column');
    expect(chart.series[0]!.values).toEqual([0, 2]);
    expect(chart.series[0]!.colour).toBe('');
    expect(chart.series[0]!.explosion).toBe(100);
    expect(chart.legend).toBe('bottom');
    expect(chart.gapWidthPercent).toBe(500);
    expect(chart.hiddenCategories).toEqual([false, false]);
  });

  test('changing type keeps data and formatting', () => {
    const chart = { ...defaultChart('column'), title: 'Sales', dataLabels: 'value' as const };
    const pie = changeChartType(chart, 'pie');
    expect(pie.typeId).toBe('pie');
    expect(pie.title).toBe('Sales');
    expect(pie.series[0]!.values).toEqual(chart.series[0]!.values);
    expect(pie.dataLabels).toBe('value');
  });

  test('data sheet operations', () => {
    let chart = defaultChart('column');
    chart = setChartCell(chart, 0, 1, 9);
    expect(chart.series[0]!.values[1]).toBe(9);
    chart = addChartCategory(chart);
    expect(chart.categories).toHaveLength(5);
    expect(chart.series[0]!.values).toHaveLength(5);
    chart = removeChartCategory(chart, 4);
    expect(chart.categories).toHaveLength(4);
    chart = addChartSeries(chart);
    expect(chart.series).toHaveLength(4);
    chart = removeChartSeries(chart, 3);
    expect(chart.series).toHaveLength(3);
  });

  test('paste/link data text round-trips (TSV, CSV, JSON)', () => {
    const parsed = parseChartDataText('\tApples\tPears\nQ1\t1\t2\nQ2\t3\t4');
    expect(parsed?.categories).toEqual(['Q1', 'Q2']);
    expect(parsed?.series.map((series) => series.name)).toEqual(['Apples', 'Pears']);
    expect(parsed!.series[1]!.values).toEqual([2, 4]);
    const csv = parseChartDataText(',Apples\nQ1,1.5');
    expect(csv!.series[0]!.values).toEqual([1.5]);
    const json = parseChartDataText('[["","A"],["Q1",7]]');
    expect(json!.series[0]!.values).toEqual([7]);
    expect(parseChartDataText('')).toBeNull();
    expect(parseChartDataText('only one row')).toBeNull();
    const chart = defaultChart('column');
    const reparsed = parseChartDataText(chartDataToText(chart));
    expect(reparsed?.categories).toEqual(chart.categories);
    expect(reparsed!.series[0]!.values).toEqual(chart.series[0]!.values);
  });

  test('statistics: regression, moving average, quartiles, histogram', () => {
    expect(linearRegression([1, 2, 3, 4])).toEqual({ slope: 1, intercept: 1 });
    expect(movingAverage([2, 4, 6])).toEqual([2, 3, 5]);
    expect(boxStats([1, 2, 3, 4, 5])).toEqual({ min: 1, q1: 2, median: 3, q3: 4, max: 5 });
    const bins = histogramBins([1, 1, 2, 9], 2);
    expect(bins.map((bin) => bin.count)).toEqual([3, 1]);
  });

  test('axis ticks and number formats', () => {
    expect(axisTicks(0, 97, null)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(axisTicks(0, 10, 2.5)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(formatChartNumber(0.426, '0%')).toBe('43%');
    expect(formatChartNumber(1234.5, 'currency')).toContain('1,234.5');
    expect(formatChartNumber(2.26, '0.0')).toBe('2.3');
  });

  test('elements, quick layouts and filters render', () => {
    const chart = applyChartQuickLayout(
      { ...defaultChart('column'), trendline: 'linear', errorBarsPercent: 10 },
      'layout-4',
    );
    expect(chart.dataTable).toBe(true);
    expect(chart.legend).toBe('bottom');
    const svg = chartSvg(chart);
    expect(svg).toContain('stroke-dasharray="6 4"');
    const filtered = normalizeChart({
      ...defaultChart('column'),
      hiddenCategories: [true, false, false, false],
      series: defaultChart('column').series.map((series, index) =>
        index === 0 ? { ...series, hidden: true } : series,
      ),
    });
    const filteredSvg = chartSvg(filtered);
    expect(filteredSvg).toContain('>Q2<');
    expect(filteredSvg.match(/>Q\d</g)).toEqual(['>Q2<', '>Q3<', '>Q4<']);
    expect(filteredSvg.match(/Series \d/g)).toEqual(['Series 2', 'Series 3']);
  });

  test('escaping and percent/stacked rendering', () => {
    const chart = normalizeChart({
      ...defaultChart('column-percent'),
      title: '<b>&"x"</b>',
      dataLabels: 'percent',
    });
    const svg = chartSvg(chart);
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).toContain('%');
  });

  test('typst marker round-trip', () => {
    const chart = { ...defaultChart('combo'), title: 'Revenue', linkSource: 'data/sales.csv' };
    const doc = { type: 'doc', content: [{ type: 'documentChart', attrs: { chart } }] };
    const { source: typst, unsupported } = tiptapToTypst(doc as never);
    expect(unsupported).toEqual([]);
    expect(typst).toContain('// dockflow-chart:');
    const back = typstToTiptap(typst);
    const node = (back.doc.content ?? []).find((entry) => entry.type === 'documentChart');
    expect(node).toBeDefined();
    const restored = normalizeChart(node?.attrs?.chart);
    expect(restored.typeId).toBe('combo');
    expect(restored.title).toBe('Revenue');
    expect(restored.linkSource).toBe('data/sales.csv');
    expect(restored.series[0]!.values).toEqual(chart.series[0]!.values);
  });
});
