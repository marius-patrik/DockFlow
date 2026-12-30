import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { createForecastSheet } from './create-forecast-sheet';
import { forecastPreview } from './forecast-preview';
import { protectedProcedure } from './procedure';

/**
 * Data > Forecast procedures (slice 21, .agents/notes/requirements/sheet-forecast.md),
 * spread into the sheet router; auto-project as MCP tools.
 */
const forecastInput = {
  workbook: sheetWorkbookSchema,
  timelineRange: z.string().min(1).max(128),
  valuesRange: z.string().min(1).max(128),
  horizon: z.number().int().min(1).max(10_000).optional(),
  forecastStart: z.number().optional(),
  confidenceLevel: z.number().min(0.01).max(0.999).optional(),
  seasonality: z.number().int().min(0).max(8760).optional(),
  dataCompletion: z.number().int().min(0).max(1).optional(),
  aggregation: z.number().int().min(1).max(7).optional(),
  chartType: z.enum(['line', 'column']).optional(),
};

export const sheetForecastProcedures = {
  forecastPreview: protectedProcedure
    .input(z.object(forecastInput))
    .mutation(({ input }) => forecastPreview(input.workbook, input)),
  createForecastSheet: protectedProcedure
    .input(z.object(forecastInput))
    .mutation(({ input }) => createForecastSheet(input.workbook, input)),
};
