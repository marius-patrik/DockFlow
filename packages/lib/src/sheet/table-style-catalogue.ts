import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { BUILTIN_TABLE_STYLES, type TableStyleEntry } from '@dockflow/lib/sheet/sheet-styles';

export function tableStyleCatalogue(workbook?: SheetWorkbook): { styles: TableStyleEntry[] } {
  const custom: TableStyleEntry[] = (workbook?.tableStyles ?? []).map((entry) => ({
    id: `custom:${entry.name}`,
    name: entry.name,
    kind: 'custom',
    headerFill: entry.headerFill,
    headerColor: entry.headerColor,
    bandFill: entry.bandFill,
    ...(entry.totalFill ? { totalFill: entry.totalFill } : {}),
  }));
  return { styles: [...BUILTIN_TABLE_STYLES, ...custom] };
}
