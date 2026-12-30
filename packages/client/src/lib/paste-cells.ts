import type {
  SheetClipboardPayload,
  SheetPasteMode,
  SheetPasteOperation,
} from '@dockflow/plugin-sheet/functions/sheet-clipboard';
import {
  columnLetters,
  type SheetCell,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseA1Range } from './parse-a1-range';
import { cellAt } from './sheet-clipboard-cell-at';
import { clone } from './sheet-clipboard-clone';
import { isBlank } from './sheet-clipboard-is-blank';
import { numberFormatStyle } from './sheet-clipboard-number-format-style';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { resolveStyle } from './sheet-clipboard-resolve-style';
import { setCell } from './sheet-clipboard-set-cell';
import { shiftFormula } from './shift-formula';

function styleExceptBorders(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  const style = resolveStyle(workbook, cell);
  if (!style) return undefined;
  delete style.bd;
  return Object.keys(style).length > 0 ? style : undefined;
}

function quoteSheetName(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

export function pasteCells(
  workbook: SheetWorkbook,
  options: {
    payload: SheetClipboardPayload;
    sheetName?: string | undefined;
    destination: string;
    mode?: SheetPasteMode | undefined;
    operation?: SheetPasteOperation | undefined;
    skipBlanks?: boolean | undefined;
    transpose?: boolean | undefined;
  },
): { workbook: SheetWorkbook; pasted: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const dest = requireRange(options.destination);
  const mode = options.mode ?? 'all';
  const operation = options.operation ?? 'none';
  const { payload } = options;
  const source = parseA1Range(payload.sourceRange);
  const sourceRow = source?.startRow ?? 0;
  const sourceColumn = source?.startColumn ?? 0;
  const byOffset = new Map(payload.cells.map((c) => [`${c.row},${c.column}`, c.cell]));
  const rows = options.transpose ? payload.columns : payload.rows;
  const columns = options.transpose ? payload.rows : payload.columns;
  let pasted = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const src = byOffset.get(options.transpose ? `${c},${r}` : `${r},${c}`);
      const targetRow = dest.startRow + r;
      const targetColumn = dest.startColumn + c;
      if (!src || isBlank(src)) {
        if (!options.skipBlanks && mode === 'all' && operation === 'none') {
          setCell(sheet, targetRow, targetColumn, undefined);
        }
        continue;
      }
      const existing = cellAt(sheet, targetRow, targetColumn);
      const rowDelta = targetRow - (sourceRow + (options.transpose ? c : r));
      const columnDelta = targetColumn - (sourceColumn + (options.transpose ? r : c));
      let cell: SheetCell | undefined;

      if (mode === 'link') {
        const ref = `${quoteSheetName(payload.sourceSheet)}!$${columnLetters(sourceColumn + (options.transpose ? r : c))}$${sourceRow + (options.transpose ? c : r) + 1}`;
        cell = { f: `=${ref}` };
      } else if (mode === 'formats') {
        cell = { ...existing, s: src.s };
        if (!cell.s) delete cell.s;
      } else if (mode === 'values' || mode === 'valuesAndNumberFormats') {
        cell = { v: src.v, t: src.t };
        if (mode === 'valuesAndNumberFormats') {
          const style = numberFormatStyle(next, src);
          if (style) cell.s = style;
        }
      } else {
        cell = structuredClone(src);
        if (cell.f) cell.f = shiftFormula(cell.f, rowDelta, columnDelta);
        if (mode === 'formulasAndNumberFormats') {
          const style = numberFormatStyle(next, src);
          if (style) cell.s = style;
          else delete cell.s;
        }
        if (mode === 'allExceptBorders') {
          const style = styleExceptBorders(next, src);
          if (style) cell.s = style;
          else delete cell.s;
        }
      }

      if (operation !== 'none') {
        const sourceValue = typeof src.v === 'number' ? src.v : undefined;
        if (sourceValue === undefined) continue;
        const destValue = typeof existing?.v === 'number' ? existing.v : 0;
        const value =
          operation === 'add'
            ? destValue + sourceValue
            : operation === 'subtract'
              ? destValue - sourceValue
              : operation === 'multiply'
                ? destValue * sourceValue
                : sourceValue === 0
                  ? '#DIV/0!'
                  : destValue / sourceValue;
        cell = { ...existing, v: value, t: typeof value === 'number' ? 2 : 1 };
        delete cell.f;
      }

      setCell(sheet, targetRow, targetColumn, cell);
      pasted += 1;
    }
  }
  return { workbook: next, pasted };
}
