import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { addWatch } from './add-watch';
import { errorCheck } from './error-check';
import { evaluateSteps } from './evaluate-steps';
import { protectedProcedure } from './procedure';
import { removeWatch } from './remove-watch';
import { setShowFormulas } from './set-show-formulas';
import { traceDependents } from './trace-dependents';
import { tracePrecedents } from './trace-precedents';
import { watchRows } from './watch-rows';

/**
 * Formulas > Formula Auditing procedures (slice 18,
 * .agents/notes/requirements/sheet-audit.md), spread into the sheet router;
 * auto-project as MCP tools. All auditing runs server-side.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const refInput = {
  ...workbookInput,
  sheetName: z.string().max(255).optional(),
  ref: z.string().min(1).max(64),
};
const traceInput = z.object({ ...refInput, levels: z.number().int().min(1).max(10).optional() });

export const sheetAuditProcedures = {
  tracePrecedents: protectedProcedure
    .input(traceInput)
    .mutation(({ input }) => tracePrecedents(input.workbook, input)),
  traceDependents: protectedProcedure
    .input(traceInput)
    .mutation(({ input }) => traceDependents(input.workbook, input)),
  errorCheck: protectedProcedure
    .input(z.object(workbookInput))
    .mutation(({ input }) => errorCheck(input.workbook)),
  evaluateFormulaSteps: protectedProcedure
    .input(z.object(refInput))
    .mutation(({ input }) => evaluateSteps(input.workbook, input)),
  watches: protectedProcedure
    .input(z.object(workbookInput))
    .query(({ input }) => ({ watches: watchRows(input.workbook) })),
  addWatch: protectedProcedure
    .input(z.object(refInput))
    .mutation(({ input }) => addWatch(input.workbook, input)),
  removeWatch: protectedProcedure
    .input(z.object(refInput))
    .mutation(({ input }) => removeWatch(input.workbook, input)),
  setShowFormulas: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        sheetName: z.string().max(255).optional(),
        show: z.boolean(),
      }),
    )
    .mutation(({ input }) => setShowFormulas(input.workbook, input)),
};
