import { clearRange } from '@dockflow/client/lib/clear-range';
import { copySheet } from '@dockflow/client/lib/copy-sheet';
import { deleteCells } from '@dockflow/client/lib/delete-cells';
import { deleteColumns } from '@dockflow/client/lib/delete-columns';
import { deleteRows } from '@dockflow/client/lib/delete-rows';
import { deleteSheet } from '@dockflow/client/lib/delete-sheet';
import { insertCells } from '@dockflow/client/lib/insert-cells';
import { insertColumns } from '@dockflow/client/lib/insert-columns';
import { insertRows } from '@dockflow/client/lib/insert-rows';
import { insertSheet } from '@dockflow/client/lib/insert-sheet';
import { moveSheet } from '@dockflow/client/lib/move-sheet';
import { renameSheet } from '@dockflow/client/lib/rename-sheet';
import { setColumnWidth } from '@dockflow/client/lib/set-column-width';
import { setHidden } from '@dockflow/client/lib/set-hidden';
import { setRowHeight } from '@dockflow/client/lib/set-row-height';
import { setSheetHidden } from '@dockflow/client/lib/set-sheet-hidden';
import { setSheetTabColor } from '@dockflow/client/lib/set-sheet-tab-color';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Cells structural operations procedures (.agents/requirements/sheet-structure.md),
 * spread into the sheet router; auto-project as MCP tools.
 */
export const sheetStructureProcedures = {
  /** Cells structural operations (.agents/requirements/sheet-structure.md). */
  insertCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        shift: z.enum(['right', 'down']),
      }),
    )
    .mutation(({ input }) => insertCells(input.workbook, input)),
  deleteCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        shift: z.enum(['left', 'up']),
      }),
    )
    .mutation(({ input }) => deleteCells(input.workbook, input)),
  insertRows: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => insertRows(input.workbook, input)),
  deleteRows: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => deleteRows(input.workbook, input)),
  insertColumns: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => insertColumns(input.workbook, input)),
  deleteColumns: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => deleteColumns(input.workbook, input)),
  clearRange: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        mode: z.enum(['all', 'formats', 'contents']),
      }),
    )
    .mutation(({ input }) => clearRange(input.workbook, input)),
  rowHeight: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        height: z.number().min(0).max(409.5).optional(),
      }),
    )
    .mutation(({ input }) => setRowHeight(input.workbook, input)),
  columnWidth: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        width: z.number().min(0).max(255).optional(),
      }),
    )
    .mutation(({ input }) => setColumnWidth(input.workbook, input)),
  setHidden: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        axis: z.enum(['rows', 'columns']),
        hidden: z.boolean(),
      }),
    )
    .mutation(({ input }) => setHidden(input.workbook, input)),
  insertSheet: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().max(255).optional(),
        position: z.enum(['before', 'after']).optional(),
        sheetName: z.string().max(255).optional(),
      }),
    )
    .mutation(({ input }) => insertSheet(input.workbook, input)),
  deleteSheet: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema, sheetName: z.string().min(1).max(255) }))
    .mutation(({ input }) => deleteSheet(input.workbook, input)),
  renameSheet: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().min(1).max(255),
        newName: z.string().min(1).max(255),
      }),
    )
    .mutation(({ input }) => renameSheet(input.workbook, input)),
  moveSheet: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().min(1).max(255),
        toIndex: z.number().int().min(0).max(255),
      }),
    )
    .mutation(({ input }) => moveSheet(input.workbook, input)),
  copySheet: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().min(1).max(255),
        newName: z.string().max(255).optional(),
      }),
    )
    .mutation(({ input }) => copySheet(input.workbook, input)),
  sheetTabColor: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().min(1).max(255),
        color: z.string().max(16).optional(),
      }),
    )
    .mutation(({ input }) => setSheetTabColor(input.workbook, input)),
  sheetHidden: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().min(1).max(255),
        state: z.enum(['visible', 'hidden', 'veryHidden']),
      }),
    )
    .mutation(({ input }) => setSheetHidden(input.workbook, input)),
};
