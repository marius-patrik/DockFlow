import { MAX_STYLE_CELLS } from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { cellStyleFormatFromCellStyle } from './cell-style-format-from-cell-style';
import { findCellStyle } from './find-cell-style';
import { normalizeCellStyleName } from './normalize-cell-style-name';
import { parseA1Range } from './parse-a1-range';
import { resolveCellStyle } from './resolve-cell-style';
import { findSheet } from './sheet-cell-styles-find-sheet';
import { materialise } from './sheet-cell-styles-materialise';

export function cellStyleFromSelection(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    name: string;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = normalizeCellStyleName(options.name);
  if (findCellStyle(workbook, name)) throw new Error(`Cell style already exists: ${name}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const cellCount =
    (parsed.endRow - parsed.startRow + 1) * (parsed.endColumn - parsed.startColumn + 1);
  if (cellCount > MAX_STYLE_CELLS) {
    throw new Error(`Range too large for a cell style: ${cellCount} cells`);
  }
  const next = structuredClone(workbook);
  const sheet = findSheet(next, options.sheetName);
  const anchor = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  const style: SheetCellStyle = {
    name,
    category: 'custom',
    format: cellStyleFormatFromCellStyle(resolveCellStyle(next, anchor)),
    protection: options.protection ?? { locked: true },
  };
  const stored = materialise(next, style);
  // The new style is assigned to the selection it was captured from.
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (let row = parsed.startRow; row <= parsed.endRow; row++) {
    for (let column = parsed.startColumn; column <= parsed.endColumn; column++) {
      assignments[`${row},${column}`] = stored.name;
    }
  }
  return { workbook: next, style: structuredClone(stored) };
}
