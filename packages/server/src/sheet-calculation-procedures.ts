import {
  sheetCalculationSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { calculateWorkbookNow } from './calculate-workbook-now';
import { calculationSettings } from './calculation-settings';
import { calculationStatus } from './calculation-status';
import { protectedProcedure } from './procedure';
import { setCalculationSettings } from './set-calculation-settings';

/**
 * Formulas > Calculation procedures (slice 19,
 * .agents/notes/requirements/sheet-calculation.md), spread into the sheet router;
 * auto-project as MCP tools. Calculation runs server-side.
 */
const workbookInput = { workbook: sheetWorkbookSchema };

export const sheetCalculationProcedures = {
  calculationSettings: protectedProcedure
    .input(z.object(workbookInput))
    .query(({ input }) => ({ settings: calculationSettings(input.workbook) })),
  setCalculationSettings: protectedProcedure
    .input(z.object({ ...workbookInput, patch: sheetCalculationSchema.partial() }))
    .mutation(({ input }) => setCalculationSettings(input.workbook, input.patch)),
  calculationStatus: protectedProcedure
    .input(z.object(workbookInput))
    .mutation(({ input }) => calculationStatus(input.workbook)),
  calculateNow: protectedProcedure
    .input(z.object(workbookInput))
    .mutation(({ input }) => calculateWorkbookNow(input.workbook, { scope: 'workbook' })),
  calculateSheet: protectedProcedure
    .input(z.object({ ...workbookInput, sheetName: z.string().max(255).optional() }))
    .mutation(({ input }) =>
      calculateWorkbookNow(input.workbook, { scope: 'sheet', sheetName: input.sheetName }),
    ),
  calculateFull: protectedProcedure
    .input(z.object(workbookInput))
    .mutation(({ input }) => calculateWorkbookNow(input.workbook, { scope: 'full' })),
};
