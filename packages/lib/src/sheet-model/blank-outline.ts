import type { SheetOutline } from './sheet-schemas';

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
