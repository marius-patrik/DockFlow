import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetWorkbook } from '../sheet-model';
import { chartInfo } from './chart-info';
import { clone } from './clone';
import { findChart } from './find-chart';
import { listCharts } from './list-charts';
import { parseRange } from './parse-range';
import type { ChartInfo, ChartPatch } from './part-01';

export function updateChart(
  workbook: SheetWorkbook,
  input: { chartId: string; patch: ChartPatch },
): { workbook: SheetWorkbook; chart: ChartInfo } {
  const next = clone(workbook);
  const { sheet, chart } = findChart(next, input.chartId);
  const patch = omitUndefined(input.patch);
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new Error('Chart name cannot be blank');
    const clash = listCharts(next).charts.some(
      (c) => c.id !== chart.id && c.name.toLowerCase() === name.toLowerCase(),
    );
    if (clash) throw new Error(`A chart named ${name} already exists`);
    patch.name = name;
  }
  if (patch.titleRef) parseRange(patch.titleRef, 'title');
  if (patch.categoriesRef) parseRange(patch.categoriesRef, 'categories');
  Object.assign(chart, patch);
  chart.gapWidth = Math.min(500, Math.max(0, Math.round(chart.gapWidth)));
  chart.overlap = Math.min(100, Math.max(-100, Math.round(chart.overlap)));
  chart.doughnutHoleSize = Math.min(90, Math.max(0, Math.round(chart.doughnutHoleSize)));
  chart.firstSliceAngle = ((Math.round(chart.firstSliceAngle) % 360) + 360) % 360;
  chart.anchor.width = Math.min(4000, Math.max(80, Math.round(chart.anchor.width)));
  chart.anchor.height = Math.min(4000, Math.max(60, Math.round(chart.anchor.height)));
  return { workbook: next, chart: chartInfo(sheet, chart) };
}
