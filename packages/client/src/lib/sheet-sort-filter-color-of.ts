import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { styleOf } from './sheet-sort-filter-style-of';

export function colorOf(
  workbook: SheetWorkbook,
  cell: SheetCell | undefined,
  sortBy: 'cellColor' | 'fontColor',
): string {
  const style = styleOf(workbook, cell);
  const rgb = sortBy === 'cellColor' ? style?.bg?.rgb : style?.cl?.rgb;
  return (rgb ?? '').toLowerCase();
}
