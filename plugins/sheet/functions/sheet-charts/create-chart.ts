import type { SheetChart, SheetChartType, SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { deriveSeries } from './derive-series';
import { listCharts } from './list-charts';
import { parseRange } from './parse-range';
import type { ChartInfo } from './part-01';
import { sheetByName } from './sheet-by-name';

export function createChart(
  workbook: SheetWorkbook,
  input: {
    sheetName?: string | undefined;
    range: string;
    type?: SheetChartType | undefined;
    title?: string | undefined;
    seriesIn?: 'columns' | 'rows' | undefined;
    name?: string | undefined;
  },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const sheet = sheetByName(next, input.sheetName);
  const range = parseRange(input.range, 'data');
  const seriesIn = input.seriesIn ?? 'columns';
  const derived = deriveSeries(sheet, range, seriesIn);
  const existing = new Set(listCharts(next).charts.map((c) => c.name.toLowerCase()));
  let n = listCharts(next).charts.length + 1;
  let name = input.name?.trim() || `Chart ${n}`;
  while (existing.has(name.toLowerCase())) name = `Chart ${++n}`;
  const chart: SheetChart = {
    id: `chart-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    name,
    type: input.type ?? 'column',
    title: input.title,
    dataRange: range,
    seriesIn,
    categoriesRef: derived.categoriesRef,
    series: derived.series,
    legend: derived.series.length > 1 ? 'bottom' : 'none',
    dataLabels: {
      showValue: false,
      showCategory: false,
      showSeries: false,
      showPercent: false,
      showLeaderLines: false,
      position: 'outsideEnd',
    },
    gapWidth: 150,
    overlap: derived.series.length > 1 ? -27 : 0,
    doughnutHoleSize: 50,
    firstSliceAngle: 0,
    palette: 'colorful',
    majorGridlines: true,
    showHiddenData: false,
    emptyCells: 'gap',
    valueAxis: { logScale: false, reverse: false },
    trendline: {
      type: 'none',
      order: 2,
      period: 2,
      forecastForward: 0,
      forecastBackward: 0,
      displayEquation: false,
      displayRSquared: false,
    },
    errorBars: { kind: 'none', value: 0 },
    anchor: {
      row: range.endRow + 2,
      column: range.startColumn,
      width: 480,
      height: 288,
    },
  };
  sheet.charts = [...(sheet.charts ?? []), chart];
  return { workbook: next, chart: chartInfo(sheet, chart) };
}
