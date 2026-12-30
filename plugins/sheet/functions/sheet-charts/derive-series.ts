import type { SheetRange } from '../sheet-a1-range';
import type { SheetChartSeries, SheetWorksheet } from '../sheet-model';
import { cellRef } from './cell-ref';
import { isNumber } from './is-number';
import { rangeCells } from './range-cells';
import { ref } from './ref';

/**
 * Derive series + categories from a source range the Excel way:
 * first row holds series names when it contains text, first column
 * holds category labels when its data cells contain text (mirrored
 * for series in rows).
 */
export function deriveSeries(
  sheet: SheetWorksheet,
  range: SheetRange,
  seriesIn: 'columns' | 'rows',
): { series: SheetChartSeries[]; categoriesRef?: string | undefined } {
  const grid = rangeCells(sheet, range);
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  if (!height || !width) throw new Error('Chart data range is empty');
  const textAt = (r: number, c: number) => typeof grid[r]?.[c] === 'string' && grid[r]?.[c] !== '';
  if (seriesIn === 'columns') {
    const hasHeaderRow =
      width > 1 ? grid[0]?.slice(1).some((_, i) => textAt(0, i + 1)) : textAt(0, 0);
    const firstDataRow = hasHeaderRow ? 1 : 0;
    const hasCategories =
      width > 1 &&
      grid
        .slice(firstDataRow)
        .some((_, i) => textAt(firstDataRow + i, 0) && !isNumber(grid[firstDataRow + i]?.[0]));
    const firstDataColumn = hasCategories ? 1 : 0;
    if (firstDataRow >= height || firstDataColumn >= width)
      throw new Error('Chart data range has no data cells');
    const series: SheetChartSeries[] = [];
    for (let c = firstDataColumn; c < width; c++) {
      series.push({
        nameRef: hasHeaderRow ? cellRef(range.startRow, range.startColumn + c) : undefined,
        name: hasHeaderRow ? undefined : `Series ${series.length + 1}`,
        valuesRef: ref({
          startRow: range.startRow + firstDataRow,
          endRow: range.endRow,
          startColumn: range.startColumn + c,
          endColumn: range.startColumn + c,
        }),
        hidden: false,
      });
    }
    return {
      series,
      categoriesRef: hasCategories
        ? ref({
            startRow: range.startRow + firstDataRow,
            endRow: range.endRow,
            startColumn: range.startColumn,
            endColumn: range.startColumn,
          })
        : undefined,
    };
  }
  const hasHeaderColumn =
    height > 1 ? grid.slice(1).some((_, i) => textAt(i + 1, 0)) : textAt(0, 0);
  const firstDataColumn = hasHeaderColumn ? 1 : 0;
  const hasCategories =
    height > 1 &&
    (grid[0]?.slice(firstDataColumn) ?? []).some(
      (_, i) => textAt(0, firstDataColumn + i) && !isNumber(grid[0]?.[firstDataColumn + i]),
    );
  const firstDataRow = hasCategories ? 1 : 0;
  if (firstDataRow >= height || firstDataColumn >= width)
    throw new Error('Chart data range has no data cells');
  const series: SheetChartSeries[] = [];
  for (let r = firstDataRow; r < height; r++) {
    series.push({
      nameRef: hasHeaderColumn ? cellRef(range.startRow + r, range.startColumn) : undefined,
      name: hasHeaderColumn ? undefined : `Series ${series.length + 1}`,
      valuesRef: ref({
        startRow: range.startRow + r,
        endRow: range.startRow + r,
        startColumn: range.startColumn + firstDataColumn,
        endColumn: range.endColumn,
      }),
      hidden: false,
    });
  }
  return {
    series,
    categoriesRef: hasCategories
      ? ref({
          startRow: range.startRow,
          endRow: range.startRow,
          startColumn: range.startColumn + firstDataColumn,
          endColumn: range.endColumn,
        })
      : undefined,
  };
}
