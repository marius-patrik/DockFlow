import { cellStyleFromSelection } from '@dockflow/client/lib/cell-style-from-selection';
import { applyCellStyle } from '@dockflow/client/lib/sheet-cell-styles-apply-cell-style';
import { cellStyleCatalogue } from '@dockflow/client/lib/sheet-cell-styles-cell-style-catalogue';
import { deleteCellStyle } from '@dockflow/client/lib/sheet-cell-styles-delete-cell-style';
import { duplicateCellStyle } from '@dockflow/client/lib/sheet-cell-styles-duplicate-cell-style';
import { mergeCellStyles } from '@dockflow/client/lib/sheet-cell-styles-merge-cell-styles';
import { upsertCellStyle } from '@dockflow/client/lib/sheet-cell-styles-upsert-cell-style';
import {
  sheetCellStyleFormatSchema,
  sheetFormatPatchSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Home Styles cell-style procedures (.agents/notes/requirements/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. The plain
 * apply/upsert/duplicate/delete/merge names (slice 15) sit alongside
 * the named-style variants, which additionally record cell->style
 * assignments, re-apply on modify, track deleted built-ins and merge
 * with skip/overwrite/rename conflict modes. All processing runs here
 * on the server; the panel renders the gallery.
 */
const protectionSchema = z.object({
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

const applyInput = z.object({
  workbook: sheetWorkbookSchema,
  sheetName: z.string().max(255).optional(),
  range: z.string().min(1).max(64),
  styleName: z.string().min(1).max(255),
});

export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
  applyCellStyle: protectedProcedure
    .input(applyInput)
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  applyNamedCellStyle: protectedProcedure
    .input(applyInput)
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  upsertCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255),
        format: sheetFormatPatchSchema,
        protection: protectionSchema.optional(),
        category: z.string().max(64).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  upsertNamedCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255),
        format: sheetCellStyleFormatSchema.optional(),
        protection: protectionSchema.optional(),
        sourceName: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  duplicateCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sourceName: z.string().min(1).max(255),
        name: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => duplicateCellStyle(input.workbook, input)),
  deleteCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255),
      }),
    )
    .mutation(({ input }) => deleteCellStyle(input.workbook, input)),
  deleteNamedCellStyle: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema, name: z.string().min(1).max(255) }))
    .mutation(({ input }) => deleteCellStyle(input.workbook, input)),
  cellStyleFromSelection: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        name: z.string().min(1).max(255),
        protection: protectionSchema.optional(),
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
  mergeCellStyles: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sourceWorkbook: sheetWorkbookSchema,
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
      }),
    )
    .mutation(({ input }) =>
      mergeCellStyles(input.workbook, {
        source: input.sourceWorkbook,
        onConflict: input.onConflict,
      }),
    ),
  mergeNamedCellStyles: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        source: sheetWorkbookSchema,
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
};
