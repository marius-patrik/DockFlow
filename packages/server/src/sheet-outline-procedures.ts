import { applySubtotals } from '@dockflow/client/lib/apply-subtotals';
import { autoOutline } from '@dockflow/client/lib/auto-outline';
import { clearOutline } from '@dockflow/client/lib/clear-outline';
import { groupRange } from '@dockflow/client/lib/group-range';
import { outlineInfo } from '@dockflow/client/lib/outline-info';
import { removeSubtotals } from '@dockflow/client/lib/remove-subtotals';
import { setGroupCollapsed } from '@dockflow/client/lib/set-group-collapsed';
import { setOutlineSettings } from '@dockflow/client/lib/set-outline-settings';
import { showOutlineLevel } from '@dockflow/client/lib/show-outline-level';
import { ungroupRange } from '@dockflow/client/lib/ungroup-range';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Data > Outline & Subtotal procedures (slice 14,
 * .agents/requirements/sheet-outline.md), spread into the sheet router;
 * auto-project as MCP tools.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const sheetInput = { ...workbookInput, sheetName: z.string().max(255).optional() };
const axisInput = z.enum(['rows', 'columns']);

export const sheetOutlineProcedures = {
  outline: protectedProcedure
    .input(z.object(sheetInput))
    .query(({ input }) => outlineInfo(input.workbook, input)),
  groupRange: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64), axis: axisInput }))
    .mutation(({ input }) => groupRange(input.workbook, input)),
  ungroupRange: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64), axis: axisInput }))
    .mutation(({ input }) => ungroupRange(input.workbook, input)),
  setGroupCollapsed: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        axis: axisInput,
        summaryIndex: z.number().int().min(0),
        collapsed: z.boolean(),
      }),
    )
    .mutation(({ input }) => setGroupCollapsed(input.workbook, input)),
  showOutlineLevel: protectedProcedure
    .input(z.object({ ...sheetInput, axis: axisInput, level: z.number().int().min(1).max(8) }))
    .mutation(({ input }) => showOutlineLevel(input.workbook, input)),
  setOutlineSettings: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        summaryBelow: z.boolean().optional(),
        summaryRight: z.boolean().optional(),
        showSymbols: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => setOutlineSettings(input.workbook, input)),
  autoOutline: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64).optional() }))
    .mutation(({ input }) => autoOutline(input.workbook, input)),
  clearOutline: protectedProcedure
    .input(z.object(sheetInput))
    .mutation(({ input }) => clearOutline(input.workbook, input)),
  applySubtotals: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        range: z.string().min(1).max(64),
        groupByColumn: z.union([z.string().min(1).max(255), z.number().int().min(0)]),
        columns: z
          .array(z.union([z.string().min(1).max(255), z.number().int().min(0)]))
          .min(1)
          .max(256),
        fn: z
          .enum([
            'average',
            'count',
            'countNums',
            'max',
            'min',
            'product',
            'stdDev',
            'stdDevP',
            'sum',
            'var',
            'varP',
          ])
          .optional(),
        replace: z.boolean().optional(),
        pageBreakBetween: z.boolean().optional(),
        summaryBelow: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => applySubtotals(input.workbook, input)),
  removeSubtotals: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64).optional() }))
    .mutation(({ input }) => removeSubtotals(input.workbook, input)),
};
