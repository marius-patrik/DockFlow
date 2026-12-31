import { applyCellFormat } from '@dockflow/client/lib/apply-cell-format';
import { formatCatalogue } from '@dockflow/client/lib/format-catalogue';
import { mergeCells } from '@dockflow/client/lib/merge-cells';
import { previewNumberFormat } from '@dockflow/client/lib/preview-number-format';
import { unmergeCells } from '@dockflow/client/lib/unmerge-cells';
import {
  sheetFormatPatchSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/** Re-exported for sheet-styles-procedures; canonical schema lives in sheet-model. */
export { sheetFormatPatchSchema } from '@dockflow/plugin-sheet/functions/sheet-model';

/**
 * Home Font/Alignment/Number formatting procedures (slice 11,
 * .agents/requirements/sheet-format.md), spread into the sheet router;
 * auto-project as MCP tools.
 */

export const sheetFormatProcedures = {
  format: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        format: sheetFormatPatchSchema,
      }),
    )
    .mutation(({ input }) => applyCellFormat(input.workbook, input)),
  mergeCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        mode: z.enum(['center', 'across', 'cells']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCells(input.workbook, input)),
  unmergeCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => unmergeCells(input.workbook, input)),
  formatCatalogue: protectedProcedure.query(() => formatCatalogue()),
  numberFormatPreview: protectedProcedure
    .input(
      z.object({
        value: z.union([z.number(), z.string().max(512)]),
        pattern: z.string().min(1).max(512),
      }),
    )
    .query(({ input }) => ({ preview: previewNumberFormat(input.value, input.pattern) })),
};
