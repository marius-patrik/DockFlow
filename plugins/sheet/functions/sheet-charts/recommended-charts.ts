import type { SheetChartType, SheetWorkbook } from '../sheet-model';
import { deriveSeries } from './derive-series';
import { isNumber } from './is-number';
import { parseRange } from './parse-range';
import { rangeCells } from './range-cells';
import { sheetByName } from './sheet-by-name';

/** Recommended Charts: Excel-style heuristics over the range shape. */
export function recommendedCharts(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range: string },
): { recommendations: { type: SheetChartType; reason: string }[] } {
  const sheet = sheetByName(workbook, input.sheetName);
  const range = parseRange(input.range, 'data');
  const { series, categoriesRef } = deriveSeries(sheet, range, 'columns');
  const values = series.map((s) => rangeCells(sheet, parseRange(s.valuesRef, 'values')).flat());
  const numeric = values.map((col) => col.filter(isNumber));
  const allPositive = numeric.every((col) => col.length > 0 && col.every((v) => v >= 0));
  const points = Math.max(...values.map((v) => v.length), 0);
  const out: { type: SheetChartType; reason: string }[] = [];
  if (series.length === 1 && allPositive && points >= 2 && points <= 8 && categoriesRef) {
    out.push({ type: 'pie', reason: 'single series of parts of a whole' });
    out.push({ type: 'doughnut', reason: 'single series of parts of a whole' });
  }
  if (!categoriesRef && series.length >= 2 && points >= 3)
    out.push({ type: 'scatter', reason: 'two numeric columns without categories' });
  if (points >= 8 || series.length >= 3)
    out.push({ type: 'line', reason: 'many points or series read best as a trend' });
  out.push({ type: 'column', reason: 'compare values across categories' });
  if (categoriesRef && points >= 6)
    out.push({ type: 'bar', reason: 'long category list reads best horizontally' });
  if (series.length > 1 && allPositive)
    out.push({ type: 'columnStacked', reason: 'series add up to a total per category' });
  const seen = new Set<string>();
  return {
    recommendations: out.filter((r) => !seen.has(r.type) && seen.add(r.type)),
  };
}
