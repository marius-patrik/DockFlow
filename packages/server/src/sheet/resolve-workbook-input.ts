import {
  type SheetWorkbook,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { TRPCError } from '@trpc/server';
import { ownedWorkbook } from './owned-workbook';

/** A workbook supplied inline, or the caller's stored workbook by id. */
export async function resolveWorkbookInput(
  userId: string,
  input: { id?: number | undefined; workbook?: SheetWorkbook | undefined },
): Promise<SheetWorkbook> {
  const workbook =
    input.workbook ??
    (input.id !== undefined
      ? sheetWorkbookSchema.parse((await ownedWorkbook(userId, input.id)).workbook)
      : null);
  if (!workbook) throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or workbook required' });
  return workbook;
}
