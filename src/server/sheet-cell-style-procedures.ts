import { z } from 'zod';
import { sheetWorkbookSchema } from '../lib/sheet-model';
import { cellStyleCatalogue, cellStyleFromSelection } from '../lib/sheet-cell-styles';
import { protectedProcedure } from './procedure';

/**
 * Slice-15 named cell-style procedures unique to this group
 * (docs/plans/sheet-cell-styles.md). The shared apply/upsert/duplicate/
 * delete/merge names keep the slice-12 inputs in
 * `sheet-styles-procedures.ts` that the panel calls; these two are
 * picked explicitly into the sheet router and auto-project as MCP tools.
 */
export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
  cellStyleFromSelection: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        name: z.string().trim().min(1).max(255),
        protection: z
          .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
          .optional(),
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
};
