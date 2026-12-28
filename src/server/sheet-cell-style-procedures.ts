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
  builtinCellStyles,
  cellStyleFromSelection,
  deleteCellStyle,
  duplicateCellStyle,
  listCellStyles,
  mergeCellStyles,
  upsertCellStyle,
} from '../lib/sheet-cell-styles';
import { sheetFormatPatchSchema, sheetWorkbookSchema } from '../lib/sheet-model';
import { protectedProcedure } from './procedure';

/**
 * Home Styles cell-style procedures (slice 15,
 * docs/plans/sheet-cell-styles.md), spread into the sheet router;
 * auto-project as MCP tools.
 */
const protectionSchema = z
  .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
  .optional();

export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
    .query(({ input }) =>
      input?.workbook
        ? { styles: listCellStyles(input.workbook) }
        : { styles: builtinCellStyles() },
    ),
  applyCellStyle: protectedProcedure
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
        format: sheetCellStyleFormatSchema.optional(),
        protection: protectionSchema.optional(),
        sourceName: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  deleteNamedCellStyle: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema, name: z.string().min(1).max(255) }))
        format: sheetFormatPatchSchema,
        protection: protectionSchema,
        category: z.string().max(64).optional(),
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
  cellStyleFromSelection: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        name: z.string().min(1).max(255),
        protection: protectionSchema.optional(),
        protection: protectionSchema,
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
  mergeNamedCellStyles: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        source: sheetWorkbookSchema,
        sourceWorkbook: sheetWorkbookSchema,
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
};
  upsertCellStyle: protectedProcedure
  mergeCellStyles: protectedProcedure
 * Home Styles cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. All
 * processing runs here on the server; the panel renders the gallery.
