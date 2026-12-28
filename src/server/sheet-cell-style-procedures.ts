import { z } from 'zod';
import {
  applyCellStyle,
  cellStyleCatalogue,
  cellStyleFromSelection,
  deleteCellStyle,
  mergeCellStyles,
  upsertCellStyle,
} from '../lib/sheet-cell-styles';
import { sheetCellStyleFormatSchema, sheetWorkbookSchema } from '../lib/sheet-model';
import { protectedProcedure } from './procedure';

/**
 * Home Styles cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. All
 * processing runs here on the server; the panel renders the gallery.
 */
const protectionSchema = z.object({
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
  applyCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        styleName: z.string().min(1).max(255),
      }),
    )
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  upsertCellStyle: protectedProcedure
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
  deleteCellStyle: protectedProcedure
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
        source: sheetWorkbookSchema,
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
};
  builtinCellStyles,
  duplicateCellStyle,
  listCellStyles,
import { sheetFormatPatchSchema, sheetWorkbookSchema } from '../lib/sheet-model';
 * Home Styles cell-style procedures (slice 15,
 * docs/plans/sheet-cell-styles.md), spread into the sheet router;
 * auto-project as MCP tools.
const protectionSchema = z
  .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
  .optional();
    .query(({ input }) =>
      input?.workbook
        ? { styles: listCellStyles(input.workbook) }
        : { styles: builtinCellStyles() },
    ),
        format: sheetFormatPatchSchema,
        protection: protectionSchema,
        category: z.string().max(64).optional(),
  duplicateCellStyle: protectedProcedure
        sourceName: z.string().min(1).max(255),
        name: z.string().min(1).max(255).optional(),
    .mutation(({ input }) => duplicateCellStyle(input.workbook, input)),
        protection: protectionSchema,
        sourceWorkbook: sheetWorkbookSchema,
 * Home Styles named cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. Slice 12
 * (sheet-styles-procedures) owns the plain apply/upsert/delete/merge
 * names; these named-style variants additionally record cell->style
 * assignments, re-apply on modify, track deleted built-ins and merge
 * with skip/overwrite/rename conflict modes.
  applyNamedCellStyle: protectedProcedure
  upsertNamedCellStyle: protectedProcedure
  deleteNamedCellStyle: protectedProcedure
  mergeNamedCellStyles: protectedProcedure
