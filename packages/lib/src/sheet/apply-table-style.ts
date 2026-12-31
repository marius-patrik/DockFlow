import { applyCellFormat } from '@dockflow/lib/sheet/apply-cell-format';
import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetFormatPatch } from '@dockflow/lib/sheet/sheet-format';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { TableStyleOptions } from '@dockflow/lib/sheet/sheet-styles';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';
import { tableStyleCatalogue } from '@dockflow/lib/sheet/table-style-catalogue';

function columnRangeRef(
  range: { startColumn: number; endColumn: number },
  row: number,
  col: number,
) {
  void range;
  const letters = (index: number) => {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  };
  return `${letters(col)}${row + 1}`;
}

export function applyTableStyle(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    styleId: string;
    options?: TableStyleOptions | undefined;
  },
): { workbook: SheetWorkbook; formatted: number; styleName: string } {
  const style = tableStyleCatalogue(workbook).styles.find(
    (s) => s.id === options.styleId || sameName(s.name, options.styleId),
  );
  if (!style) throw new Error(`Table style not found: ${options.styleId}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const opts: Required<TableStyleOptions> = {
    headerRow: options.options?.headerRow ?? true,
    totalRow: options.options?.totalRow ?? false,
    bandedRows: options.options?.bandedRows ?? true,
    bandedColumns: options.options?.bandedColumns ?? false,
    firstColumn: options.options?.firstColumn ?? false,
    lastColumn: options.options?.lastColumn ?? false,
    filterButtons: options.options?.filterButtons ?? false,
  };
  let next = clone(workbook);
  let formatted = 0;
  const apply = (row: number, col: number, patch: SheetFormatPatch) => {
    const ref = columnRangeRef(parsed, row, col);
    const result = applyCellFormat(next, {
      sheetName: options.sheetName,
      range: ref,
      format: patch,
    });
    next = result.workbook;
    formatted += result.formatted;
  };
  for (let row = parsed.startRow; row <= parsed.endRow; row++) {
    const isHeader = opts.headerRow && row === parsed.startRow;
    const isTotal = opts.totalRow && row === parsed.endRow && !isHeader;
    const dataIndex = row - parsed.startRow - (opts.headerRow ? 1 : 0);
    for (let col = parsed.startColumn; col <= parsed.endColumn; col++) {
      const colIndex = col - parsed.startColumn;
      const patch: SheetFormatPatch = {};
      if (isHeader) {
        patch.fillColor = style.headerFill;
        patch.fontColor = style.headerColor;
        patch.bold = true;
        if (style.kind === 'light') {
          patch.border = { preset: 'bottom', style: 'medium', color: style.headerColor };
        }
      } else if (isTotal) {
        patch.bold = true;
        patch.fillColor = style.totalFill ?? style.bandFill;
        patch.border = { preset: 'top', style: 'medium', color: style.headerFill };
      } else {
        const banded =
          (opts.bandedRows && dataIndex % 2 === 1) || (opts.bandedColumns && colIndex % 2 === 1);
        patch.fillColor = banded ? style.bandFill : '#ffffff';
        if (
          (opts.firstColumn && col === parsed.startColumn) ||
          (opts.lastColumn && col === parsed.endColumn)
        ) {
          patch.bold = true;
        }
      }
      apply(row, col, patch);
    }
  }
  if (opts.filterButtons && opts.headerRow) {
    const sheet = options.sheetName
      ? Object.values(next.sheets).find((s) => s.name === options.sheetName)
      : next.sheets[next.sheetOrder[0] as string];
    if (!sheet) throw new Error(`Sheet not found: ${options.sheetName ?? '(first)'}`);
    sheet.autoFilter = { range: { ...parsed }, criteria: sheet.autoFilter?.criteria ?? [] };
  }
  return { workbook: next, formatted, styleName: style.name };
}
