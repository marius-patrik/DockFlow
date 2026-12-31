import { MAX_STYLE_CELLS } from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyCellFormatToCells } from './apply-cell-format-to-cells';
import { findCellStyle } from './find-cell-style';
import { normalizeCellStyleName } from './normalize-cell-style-name';
import { parseA1Range } from './parse-a1-range';
import { findSheet } from './sheet-cell-styles-find-sheet';
import { materialise } from './sheet-cell-styles-materialise';
import { sameName } from './sheet-cell-styles-same-name';
import { styleFormat } from './sheet-cell-styles-style-format';

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; styleName: string },
): { workbook: SheetWorkbook; applied: number } {
  const styleName = normalizeCellStyleName(options.styleName);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  let next = structuredClone(workbook);
  const visible = findCellStyle(next, styleName);
  if (!visible) throw new Error(`Cell style not found: ${options.styleName}`);
  const style = materialise(next, visible);
  const sheet = findSheet(next, options.sheetName);
  // Whole row/column ranges clamp to the used extent (slice 11 rule).
  let { endRow, endColumn } = parsed;
  const area = (endRow - parsed.startRow + 1) * (endColumn - parsed.startColumn + 1);
  if (area > 100_000) {
    let maxRow = parsed.startRow;
    let maxColumn = parsed.startColumn;
    for (const [rowKey, row] of Object.entries(sheet.cellData)) {
      maxRow = Math.max(maxRow, Number(rowKey));
      for (const columnKey of Object.keys(row)) {
        maxColumn = Math.max(maxColumn, Number(columnKey));
      }
    }
    endRow = Math.min(endRow, maxRow);
    endColumn = Math.min(endColumn, maxColumn);
  }
  const cells: [number, number][] = [];
  for (let row = parsed.startRow; row <= endRow; row++) {
    for (let column = parsed.startColumn; column <= endColumn; column++) {
      cells.push([row, column]);
    }
  }
  if (cells.length > MAX_STYLE_CELLS) {
    throw new Error(`Range too large for a cell style: ${cells.length} cells`);
  }
  const isNormal = sameName(style.name, 'Normal');
  if (isNormal) {
    // Normal resets the cell first, then its own format applies.
    next = applyCellFormatToCells(next, {
      sheetName: sheet.name,
      cells,
      format: { clearFormats: true },
    }).workbook;
  }
  const result = applyCellFormatToCells(next, {
    sheetName: sheet.name,
    cells,
    format: styleFormat(style),
  });
  next = result.workbook;
  // Normal clears the assignment: no assignment is Normal.
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (const [row, column] of cells) {
    const key = `${row},${column}`;
    if (isNormal) delete assignments[key];
    else assignments[key] = style.name;
  }
  if (!Object.keys(assignments).length) delete next.cellStyleAssignments[sheet.id];
  return { workbook: next, applied: result.formatted };
}
