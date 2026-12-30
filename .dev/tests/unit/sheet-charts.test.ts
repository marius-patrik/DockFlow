import { describe, expect, test } from 'bun:test';
import {
  addChartSeries,
  chartData,
  createChart,
  deleteChart,
  listCharts,
  niceAxis,
  recommendedCharts,
  removeChartSeries,
  setChartSeries,
  switchChartRowColumn,
  updateChart,
} from '../../../plugins/sheet/functions/sheet-charts';
import {
  blankWorkbook,
  type SheetWorkbook,
  sheetWorkbookSchema,
} from '../../../plugins/sheet/functions/sheet-model';

function salesWorkbook(): SheetWorkbook {
  const wb = blankWorkbook('Sales');
  const sheet = wb.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  const rows: (string | number | null)[][] = [
    ['Month', 'Apples', 'Pears'],
    ['Jan', 10, 4],
    ['Feb', 20, null],
    ['Mar', 30, 12],
    ['Apr', 40, 16],
  ];
  rows.forEach((row, r) => {
    sheet.cellData[String(r)] = {};
    row.forEach((v, c) => {
      if (v !== null) (sheet.cellData[String(r)] as Record<string, unknown>)[String(c)] = { v };
    });
  });
  return wb;
}

describe('sheet charts', () => {
  test('create from range infers series names and categories', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:C5' });
    expect(chart.name).toBe('Chart 1');
    expect(chart.seriesCount).toBe(2);
    expect(listCharts(workbook).charts).toHaveLength(1);
    const { chart: data } = chartData(workbook, { chartId: chart.id });
    expect(data.categories).toEqual(['Jan', 'Feb', 'Mar', 'Apr']);
    expect(data.series.map((s) => s.name)).toEqual(['Apples', 'Pears']);
    expect(data.series[0]?.values).toEqual([10, 20, 30, 40]);
    expect(data.series[1]?.values).toEqual([4, null, 12, 16]);
    // Old saves without charts still parse; new workbook round-trips.
    expect(sheetWorkbookSchema.parse(JSON.parse(JSON.stringify(workbook)))).toBeTruthy();
  });

  test('empty-cell modes: zero fills, span interpolates', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:C5' });
    const zero = updateChart(workbook, { chartId: chart.id, patch: { emptyCells: 'zero' } });
    expect(chartData(zero.workbook, { chartId: chart.id }).chart.series[1]?.values).toEqual([
      4, 0, 12, 16,
    ]);
    const span = updateChart(workbook, { chartId: chart.id, patch: { emptyCells: 'span' } });
    expect(chartData(span.workbook, { chartId: chart.id }).chart.series[1]?.values).toEqual([
      4, 8, 12, 16,
    ]);
  });

  test('hidden rows are excluded unless showHiddenData', () => {
    const wb = salesWorkbook();
    (wb.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>).rowData['2'] = {
      hd: 1,
    };
    const { workbook, chart } = createChart(wb, { range: 'A1:C5' });
    expect(chartData(workbook, { chartId: chart.id }).chart.categories).toEqual([
      'Jan',
      'Mar',
      'Apr',
    ]);
    const shown = updateChart(workbook, { chartId: chart.id, patch: { showHiddenData: true } });
    expect(chartData(shown.workbook, { chartId: chart.id }).chart.categories).toHaveLength(4);
  });

  test('switch row/column re-derives series', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:C5' });
    const switched = switchChartRowColumn(workbook, { chartId: chart.id });
    const { chart: data } = chartData(switched.workbook, { chartId: chart.id });
    expect(data.series.map((s) => s.name)).toEqual(['Jan', 'Feb', 'Mar', 'Apr']);
    expect(data.categories).toEqual(['Apples', 'Pears']);
    expect(data.series[0]?.values).toEqual([10, 4]);
  });

  test('recommended charts follow range shape', () => {
    const single = recommendedCharts(salesWorkbook(), { range: 'A1:B5' });
    expect(single.recommendations.map((r) => r.type)).toContain('pie');
    const multi = recommendedCharts(salesWorkbook(), { range: 'A1:C5' });
    expect(multi.recommendations.map((r) => r.type)).toContain('column');
    expect(multi.recommendations.map((r) => r.type)).toContain('columnStacked');
  });

  test('percent-stacked percents and axis cap at 100%', () => {
    const { workbook, chart } = createChart(salesWorkbook(), {
      range: 'A1:C5',
      type: 'columnPercentStacked',
    });
    const { chart: data } = chartData(workbook, { chartId: chart.id });
    expect(data.series[0]?.percents[0]).toBeCloseTo(10 / 14);
    expect(data.axis.max).toBe(1);
  });

  test('pie percents, point colours and linked title', () => {
    const wb = salesWorkbook();
    (wb.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>).cellData['6'] = {
      '0': { v: 'Fruit share' },
    };
    const { workbook, chart } = createChart(wb, { range: 'A1:B5', type: 'pie' });
    const linked = updateChart(workbook, { chartId: chart.id, patch: { titleRef: 'A7' } });
    const { chart: data } = chartData(linked.workbook, { chartId: chart.id });
    expect(data.title).toBe('Fruit share');
    expect(data.series[0]?.percents).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(new Set(data.series[0]?.pointColors).size).toBe(4);
  });

  test('nice axis uses 1/2/5 steps and honours explicit bounds', () => {
    expect(niceAxis(0, 97)).toEqual({
      min: 0,
      max: 100,
      step: 20,
      ticks: [0, 20, 40, 60, 80, 100],
    });
    expect(niceAxis(-3, 7).min).toBeLessThanOrEqual(-3);
    expect(niceAxis(0, 10, { min: 2, max: 8, majorUnit: 2 }).ticks).toEqual([2, 4, 6, 8]);
    expect(niceAxis(3, 900, { logScale: true }).ticks).toEqual([1, 10, 100, 1000]);
  });

  test('linear trendline equation, R² and forecast', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:B5', type: 'line' });
    const withTrend = updateChart(workbook, {
      chartId: chart.id,
      patch: {
        trendline: {
          type: 'linear',
          order: 2,
          period: 2,
          forecastForward: 1,
          forecastBackward: 0,
          displayEquation: true,
          displayRSquared: true,
        },
      },
    });
    const trend = chartData(withTrend.workbook, { chartId: chart.id }).chart.series[0]?.trendline;
    expect(trend?.equation).toBe('y = 10x + 10');
    expect(trend?.rSquared).toBeCloseTo(1);
    expect(trend?.points[trend.points.length - 1]).toEqual({ x: 4, y: 50 });
  });

  test('moving average and error bars compute server-side', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:B5', type: 'line' });
    const patched = updateChart(workbook, {
      chartId: chart.id,
      patch: {
        trendline: {
          type: 'movingAverage',
          order: 2,
          period: 2,
          forecastForward: 0,
          forecastBackward: 0,
          displayEquation: false,
          displayRSquared: false,
        },
        errorBars: { kind: 'percentage', value: 10 },
      },
    });
    const series = chartData(patched.workbook, { chartId: chart.id }).chart.series[0];
    expect(series?.trendline?.points.map((p) => p.y)).toEqual([15, 25, 35]);
    expect(series?.errorBars).toEqual([1, 2, 3, 4]);
  });

  test('add/edit/remove series and delete chart', () => {
    const { workbook, chart } = createChart(salesWorkbook(), { range: 'A1:B5' });
    const added = addChartSeries(workbook, {
      chartId: chart.id,
      valuesRef: 'C2:C5',
      name: 'Pears',
    });
    expect(added.chart.seriesCount).toBe(2);
    const edited = setChartSeries(added.workbook, {
      chartId: chart.id,
      index: 1,
      patch: { hidden: true },
    });
    expect(chartData(edited.workbook, { chartId: chart.id }).chart.series).toHaveLength(1);
    const removed = removeChartSeries(edited.workbook, { chartId: chart.id, index: 1 });
    expect(removed.chart.seriesCount).toBe(1);
    expect(() => removeChartSeries(removed.workbook, { chartId: chart.id, index: 0 })).toThrow(
      /at least one/,
    );
    const deleted = deleteChart(removed.workbook, { chartId: chart.id });
    expect(listCharts(deleted.workbook).charts).toHaveLength(0);
  });

  test('update clamps adjustable settings and refuses name clashes', () => {
    const first = createChart(salesWorkbook(), { range: 'A1:B5' });
    const second = createChart(first.workbook, { range: 'A1:B5' });
    expect(second.chart.name).toBe('Chart 2');
    expect(() =>
      updateChart(second.workbook, { chartId: second.chart.id, patch: { name: 'Chart 1' } }),
    ).toThrow(/already exists/);
    const clamped = updateChart(second.workbook, {
      chartId: second.chart.id,
      patch: { gapWidth: 999, overlap: -500, doughnutHoleSize: 200, firstSliceAngle: 400 },
    });
    const sheet = clamped.workbook.sheets['sheet-1'];
    const object = sheet?.charts.find((c) => c.id === second.chart.id);
    expect(object?.gapWidth).toBe(500);
    expect(object?.overlap).toBe(-100);
    expect(object?.doughnutHoleSize).toBe(90);
    expect(object?.firstSliceAngle).toBe(40);
  });

  test('histogram bins the first series and reports bin shares', () => {
    const { workbook, chart } = createChart(salesWorkbook(), {
      range: 'A1:B5',
      type: 'histogram',
    });
    const { chart: data } = chartData(workbook, { chartId: chart.id });
    // Values 10/20/30/40: Sturges bins = ceil(log2(4)) + 1 = 3 bins of width 10.
    expect(data.categories).toEqual(['10\u201320', '20\u201330', '30\u201340']);
    expect(data.series).toHaveLength(1);
    expect(data.series[0]?.values).toEqual([1, 1, 2]);
    expect(data.series[0]?.percents).toEqual([0.25, 0.25, 0.5]);
    expect(sheetWorkbookSchema.parse(JSON.parse(JSON.stringify(workbook)))).toBeTruthy();
  });

  test('pareto sorts descending with cumulative share and line', () => {
    const { workbook, chart } = createChart(salesWorkbook(), {
      range: 'A1:B5',
      type: 'pareto',
    });
    const { chart: data } = chartData(workbook, { chartId: chart.id });
    expect(data.categories).toEqual(['Apr', 'Mar', 'Feb', 'Jan']);
    expect(data.series[0]?.values).toEqual([40, 30, 20, 10]);
    expect(data.series[0]?.percents).toEqual([0.4, 0.7, 0.9, 1]);
    expect(data.series[0]?.trendline?.points).toEqual([
      { x: 0, y: 40 },
      { x: 1, y: 70 },
      { x: 2, y: 90 },
      { x: 3, y: 100 },
    ]);
    // Axis reaches the cumulative total, not just the tallest bar.
    expect(data.axis.max).toBeGreaterThanOrEqual(100);
  });

  test('invalid ranges and unknown charts throw', () => {
    expect(() => createChart(salesWorkbook(), { range: 'nope' })).toThrow(/Invalid/);
    expect(() => chartData(salesWorkbook(), { chartId: 'missing' })).toThrow(/not found/);
  });
});
