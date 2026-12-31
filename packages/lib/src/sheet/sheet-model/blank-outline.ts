import type { SheetOutline } from '@dockflow/lib/sheet/sheet-model/sheet-schemas';

export const blankOutline = (): SheetOutline => ({
  summaryBelow: true,
  summaryRight: true,
  showSymbols: true,
  rowLevels: {},
  columnLevels: {},
  collapsedRows: [],
  collapsedColumns: [],
  rowBreaks: [],
});
