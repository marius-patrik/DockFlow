import { columnLetters, type SheetPageSetup } from '@dockflow/plugin-sheet/functions/sheet-model';

export function printTitlesRefs(setup: SheetPageSetup): {
  rows?: string | undefined;
  columns?: string | undefined;
} {
  const { rows, columns } = setup.printTitles;
  return {
    rows: rows ? `${rows.start + 1}:${rows.end + 1}` : undefined,
    columns: columns ? `${columnLetters(columns.start)}:${columnLetters(columns.end)}` : undefined,
  };
}
