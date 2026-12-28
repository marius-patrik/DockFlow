import { z } from 'zod';
import {
  applyCellStyle,
  cellStyleCatalogue,
  cellStyleFromSelection,
  deleteCellStyle,
  duplicateCellStyle,
  mergeCellStyles,
  upsertCellStyle,
} from '../lib/sheet-cell-styles';
import { sheetFormatPatchSchema, sheetWorkbookSchema } from '../lib/sheet-model';
import { protectedProcedure } from './procedure';

/**
 * Home Styles named cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. Slice 12
 * (sheet-styles-procedures) owns the plain apply/upsert/delete/merge
 * names; these named-style variants additionally record cell->style
 * assignments, re-apply on modify, track deleted built-ins and merge
 * with skip/overwrite/rename conflict modes.
 */
const protectionSchema = z.object({
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
  applyNamedCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        styleName: z.string().min(1).max(255),
      }),
    )
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  upsertNamedCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255),
        format: sheetFormatPatchSchema.optional(),
        protection: protectionSchema.optional(),
        sourceName: z.string().min(1).max(255).optional(),
        category: z.string().max(64).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  duplicateNamedCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sourceName: z.string().min(1).max(255).optional(),
        styleName: z.string().min(1).max(255).optional(),
        name: z.string().min(1).max(255).optional(),
        newName: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) =>
      duplicateCellStyle(input.workbook, {
        sourceName: input.sourceName ?? input.styleName ?? '',
        name: input.name ?? input.newName,
      }),
    ),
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
  mergeNamedCellStyles: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        source: sheetWorkbookSchema.optional(),
        sourceWorkbook: sheetWorkbookSchema.optional(),
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
};
