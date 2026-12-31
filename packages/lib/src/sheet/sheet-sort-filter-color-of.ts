import type { SheetCell, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { styleOf } from '@dockflow/lib/sheet/sheet-sort-filter-style-of';

export function colorOf(
  workbook: SheetWorkbook,
  cell: SheetCell | undefined,
  sortBy: 'cellColor' | 'fontColor',
): string {
  const style = styleOf(workbook, cell);
  const rgb = sortBy === 'cellColor' ? style?.bg?.rgb : style?.cl?.rgb;
  return (rgb ?? '').toLowerCase();
}
