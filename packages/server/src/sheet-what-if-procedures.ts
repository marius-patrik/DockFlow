import {
  sheetScenarioSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { consolidate } from './consolidate';
import { dataTable } from './data-table';
import { deleteScenario } from './delete-scenario';
import { flashFill } from './flash-fill';
import { goalSeek } from './goal-seek';
import { mergeScenarios } from './merge-scenarios';
import { protectedProcedure } from './procedure';
import { scenarioSummary } from './scenario-summary';
import { showScenario } from './show-scenario';
import { upsertScenario } from './upsert-scenario';

/**
 * Data > What-If / Consolidate / Flash Fill procedures (slice 20,
 * .agents/notes/requirements/sheet-what-if.md), spread into the sheet router;
 * auto-project as MCP tools. Processing runs server-side.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const ref = z.string().min(1).max(64);

export const sheetWhatIfProcedures = {
  goalSeek: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        setCell: ref,
        toValue: z.number(),
        byChangingCell: ref,
      }),
    )
    .mutation(({ input }) => goalSeek(input.workbook, input)),
  dataTable: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        resultCell: ref,
        destination: ref,
        rowInputCell: ref.optional(),
        columnInputCell: ref.optional(),
        rowValues: z.array(z.number()).max(1024).optional(),
        columnValues: z.array(z.number()).max(1024).optional(),
      }),
    )
    .mutation(({ input }) => dataTable(input.workbook, input)),
  upsertScenario: protectedProcedure
    .input(z.object({ ...workbookInput, scenario: sheetScenarioSchema }))
    .mutation(({ input }) => upsertScenario(input.workbook, input.scenario)),
  deleteScenario: protectedProcedure
    .input(z.object({ ...workbookInput, id: z.string().min(1).max(128) }))
    .mutation(({ input }) => deleteScenario(input.workbook, input.id)),
  showScenario: protectedProcedure
    .input(z.object({ ...workbookInput, id: z.string().min(1).max(128) }))
    .mutation(({ input }) => showScenario(input.workbook, input.id)),
  mergeScenarios: protectedProcedure
    .input(z.object({ ...workbookInput, other: sheetWorkbookSchema }))
    .mutation(({ input }) => mergeScenarios(input.workbook, input.other)),
  scenarioSummary: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        resultCells: z.array(ref).max(32).default([]),
      }),
    )
    .mutation(({ input }) => scenarioSummary(input.workbook, input.resultCells)),
  consolidate: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        function: z.enum(['sum', 'average', 'count', 'max', 'min', 'product', 'stdDev', 'var']),
        references: z.array(z.string().min(3).max(128)).min(1).max(64),
        destination: ref,
        topRow: z.boolean().optional(),
        leftColumn: z.boolean().optional(),
        createLinks: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => consolidate(input.workbook, input)),
  flashFill: protectedProcedure
    .input(
      z.object({
        examples: z
          .array(z.object({ source: z.string().max(4096), filled: z.string().max(4096) }))
          .min(1)
          .max(64),
        sources: z.array(z.string().max(4096)).max(100_000),
      }),
    )
    .mutation(({ input }) => flashFill(input)),
};
