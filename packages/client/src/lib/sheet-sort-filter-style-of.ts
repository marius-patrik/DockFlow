import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function styleOf(workbook: SheetWorkbook, cell: SheetCell | undefined) {
  if (!cell?.s) return undefined;
  const style = typeof cell.s === 'string' ? workbook.styles[cell.s] : cell.s;
  return style as { bg?: { rgb?: string }; cl?: { rgb?: string } } | undefined;
}
