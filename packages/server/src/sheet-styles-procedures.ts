import { applyTableStyle } from '@dockflow/client/lib/apply-table-style';
import { deleteTableStyle } from '@dockflow/client/lib/delete-table-style';
import { applyCellStyle } from '@dockflow/client/lib/sheet-styles-apply-cell-style';
import { cellStyleCatalogue } from '@dockflow/client/lib/sheet-styles-cell-style-catalogue';
import { deleteCellStyle } from '@dockflow/client/lib/sheet-styles-delete-cell-style';
import { duplicateCellStyle } from '@dockflow/client/lib/sheet-styles-duplicate-cell-style';
import { mergeCellStyles } from '@dockflow/client/lib/sheet-styles-merge-cell-styles';
import { upsertCellStyle } from '@dockflow/client/lib/sheet-styles-upsert-cell-style';
import { tableStyleCatalogue } from '@dockflow/client/lib/table-style-catalogue';
import { upsertTableStyle } from '@dockflow/client/lib/upsert-table-style';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { sheetFormatPatchSchema } from './sheet-format-procedures';

/**
 * Home Styles procedures (slice 12, .agents/requirements/sheet-styles.md),
 * spread into the sheet router; auto-project as MCP tools.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const rangeInput = {
  sheetName: z.string().max(255).optional(),
  range: z.string().min(1).max(64),
};

export const sheetStylesProcedures = {
  cellStyles: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }))
    .query(({ input }) => cellStyleCatalogue(input.workbook)),
  applyCellStyle: protectedProcedure
    .input(z.object({ ...workbookInput, ...rangeInput, styleName: z.string().min(1).max(255) }))
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  upsertCellStyle: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        name: z.string().trim().min(1).max(255),
        category: z.string().max(128).optional(),
        patch: sheetFormatPatchSchema.optional(),
        protection: z
          .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
          .optional(),
        fromRange: z.string().min(1).max(64).optional(),
        sheetName: z.string().max(255).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  duplicateCellStyle: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        styleName: z.string().min(1).max(255),
        newName: z.string().trim().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => duplicateCellStyle(input.workbook, input)),
  deleteCellStyle: protectedProcedure
    .input(z.object({ ...workbookInput, styleName: z.string().min(1).max(255) }))
    .mutation(({ input }) => deleteCellStyle(input.workbook, input)),
  mergeCellStyles: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        source: sheetWorkbookSchema,
        overwrite: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
  tableStyles: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }))
    .query(({ input }) => tableStyleCatalogue(input.workbook)),
  applyTableStyle: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        ...rangeInput,
        styleId: z.string().min(1).max(255),
        options: z
          .object({
            headerRow: z.boolean().optional(),
            totalRow: z.boolean().optional(),
            bandedRows: z.boolean().optional(),
            bandedColumns: z.boolean().optional(),
            firstColumn: z.boolean().optional(),
            lastColumn: z.boolean().optional(),
            filterButtons: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => applyTableStyle(input.workbook, input)),
  upsertTableStyle: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        name: z.string().trim().min(1).max(255),
        headerFill: z.string().max(16),
        headerColor: z.string().max(16).default('#ffffff'),
        bandFill: z.string().max(16),
        totalFill: z.string().max(16).optional(),
      }),
    )
    .mutation(({ input }) => upsertTableStyle(input.workbook, input)),
  deleteTableStyle: protectedProcedure
    .input(z.object({ ...workbookInput, name: z.string().min(1).max(255) }))
    .mutation(({ input }) => deleteTableStyle(input.workbook, input)),
};
