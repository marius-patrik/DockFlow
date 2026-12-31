import {
  blankOutline,
  blankPageSetup,
  type SheetWorkbook,
  type SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';
import { sheetNameError } from '@dockflow/lib/sheet/sheet-name-error';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { newSheetId } from '@dockflow/lib/sheet/sheet-structure-new-sheet-id';
import { requireSheet } from '@dockflow/lib/sheet/sheet-structure-require-sheet';
import { uniqueSheetName } from '@dockflow/lib/sheet/sheet-structure-unique-sheet-name';

/* ------------------------------------------------------------------ */

function blankSheet(id: string, name: string): SheetWorksheet {
  return {
    id,
    name,
    rowCount: 1000,
    columnCount: 26,
    cellData: {},
    mergeData: [],
    rowData: {},
    columnData: {},
    conditionalFormats: [],
    tables: [],
    outline: blankOutline(),
    hyperlinks: [],
    pageSetup: blankPageSetup(),
    showFormulas: false,
    charts: [],
    dataValidations: [],
  };
}

export function insertSheet(
  workbook: SheetWorkbook,
  options: {
    name?: string | undefined;
    position?: 'before' | 'after' | undefined;
    sheetName?: string | undefined;
  },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  if (next.sheetOrder.length >= 256) throw new Error('Workbook sheet limit reached');
  const name = options.name
    ? (() => {
        const error = sheetNameError(next, options.name as string);
        if (error) throw new Error(error);
        return (options.name as string).trim();
      })()
    : uniqueSheetName(next, 'Sheet');
  const id = newSheetId(next);
  next.sheets[id] = blankSheet(id, name);
  const anchor = options.sheetName ? requireSheet(next, options.sheetName) : undefined;
  const anchorIndex = anchor ? next.sheetOrder.indexOf(anchor.id) : next.sheetOrder.length - 1;
  const insertAt = options.position === 'before' ? anchorIndex : anchorIndex + 1;
  next.sheetOrder.splice(insertAt, 0, id);
  return { workbook: next, sheetName: name };
}
