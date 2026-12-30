import {
  addChartSeries,
  chartData,
  createChart,
  deleteChart,
  listCharts,
  recommendedCharts,
  removeChartSeries,
  setChartSeries,
  switchChartRowColumn,
  updateChart,
} from '@dockflow/plugin-sheet/functions/sheet-charts';
import {
  sheetChartTypeSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Insert > Charts procedures (slice 18, .agents/notes/requirements/sheet-charts.md),
 * spread into the sheet router; auto-project as MCP tools. Chart
 * computation runs here on the server; the panel only renders.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const chartInput = { ...workbookInput, chartId: z.string().min(1).max(255) };
const rangeInput = z.string().min(1).max(64);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const chartPatchInput = z
  .object({
    name: z.string().min(1).max(255).optional(),
    type: sheetChartTypeSchema.optional(),
    title: z.string().max(512).optional(),
    titleRef: z.string().max(64).optional(),
    categoryAxisTitle: z.string().max(512).optional(),
    valueAxisTitle: z.string().max(512).optional(),
    categoriesRef: z.string().max(64).optional(),
    legend: z.enum(['none', 'right', 'bottom', 'top', 'left']).optional(),
    dataLabels: z
      .object({
        showValue: z.boolean().default(false),
        showCategory: z.boolean().default(false),
        showSeries: z.boolean().default(false),
        showPercent: z.boolean().default(false),
        showLeaderLines: z.boolean().default(false),
        position: z
          .enum(['outsideEnd', 'insideEnd', 'insideBase', 'center', 'bestFit'])
          .default('outsideEnd'),
      })
      .optional(),
    gapWidth: z.number().int().min(0).max(500).optional(),
    overlap: z.number().int().min(-100).max(100).optional(),
    doughnutHoleSize: z.number().int().min(0).max(90).optional(),
    firstSliceAngle: z.number().int().min(0).max(360).optional(),
    palette: z.enum(['colorful', 'monochromatic']).optional(),
    majorGridlines: z.boolean().optional(),
    showHiddenData: z.boolean().optional(),
    emptyCells: z.enum(['gap', 'zero', 'span']).optional(),
    valueAxis: z
      .object({
        min: z.number().optional(),
        max: z.number().optional(),
        majorUnit: z.number().positive().optional(),
        logScale: z.boolean().default(false),
        reverse: z.boolean().default(false),
      })
      .optional(),
    trendline: z
      .object({
        type: z
          .enum([
            'none',
            'linear',
            'exponential',
            'logarithmic',
            'power',
            'polynomial',
            'movingAverage',
          ])
          .default('none'),
        order: z.number().int().min(2).max(6).default(2),
        period: z.number().int().min(2).max(100).default(2),
        forecastForward: z.number().min(0).max(1000).default(0),
        forecastBackward: z.number().min(0).max(1000).default(0),
        displayEquation: z.boolean().default(false),
        displayRSquared: z.boolean().default(false),
      })
      .optional(),
    errorBars: z
      .object({
        kind: z
          .enum(['none', 'fixed', 'percentage', 'standardDeviation', 'standardError'])
          .default('none'),
        value: z.number().min(0).max(1_000_000).default(0),
      })
      .optional(),
    anchor: z
      .object({
        row: z.number().int().min(0).default(0),
        column: z.number().int().min(0).default(0),
        width: z.number().int().min(80).max(4000).default(480),
        height: z.number().int().min(60).max(4000).default(288),
      })
      .optional(),
  })
  .strict();

export const sheetChartsProcedures = {
  charts: protectedProcedure
    .input(z.object(workbookInput))
    .query(({ input }) => listCharts(input.workbook)),
  recommendedCharts: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        sheetName: z.string().max(255).optional(),
        range: rangeInput,
      }),
    )
    .mutation(({ input }) => recommendedCharts(input.workbook, input)),
  createChart: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        sheetName: z.string().max(255).optional(),
        range: rangeInput,
        type: sheetChartTypeSchema.optional(),
        title: z.string().max(512).optional(),
        seriesIn: z.enum(['columns', 'rows']).optional(),
        name: z.string().min(1).max(255).optional(),
      }),
    )
    .mutation(({ input }) => createChart(input.workbook, input)),
  updateChart: protectedProcedure
    .input(z.object({ ...chartInput, patch: chartPatchInput }))
    .mutation(({ input }) => updateChart(input.workbook, input)),
  deleteChart: protectedProcedure
    .input(z.object(chartInput))
    .mutation(({ input }) => deleteChart(input.workbook, input)),
  switchChartRowColumn: protectedProcedure
    .input(z.object(chartInput))
    .mutation(({ input }) => switchChartRowColumn(input.workbook, input)),
  addChartSeries: protectedProcedure
    .input(
      z.object({
        ...chartInput,
        valuesRef: rangeInput,
        name: z.string().max(255).optional(),
        nameRef: z.string().max(64).optional(),
        categoriesRef: z.string().max(64).optional(),
        color: hexColor.optional(),
      }),
    )
    .mutation(({ input }) => addChartSeries(input.workbook, input)),
  setChartSeries: protectedProcedure
    .input(
      z.object({
        ...chartInput,
        index: z.number().int().min(0).max(254),
        patch: z
          .object({
            name: z.string().max(255).optional(),
            nameRef: z.string().max(64).optional(),
            valuesRef: rangeInput.optional(),
            categoriesRef: z.string().max(64).optional(),
            color: hexColor.optional(),
            hidden: z.boolean().optional(),
          })
          .strict(),
      }),
    )
    .mutation(({ input }) => setChartSeries(input.workbook, input)),
  removeChartSeries: protectedProcedure
    .input(z.object({ ...chartInput, index: z.number().int().min(0).max(254) }))
    .mutation(({ input }) => removeChartSeries(input.workbook, input)),
  chartData: protectedProcedure
    .input(z.object(chartInput))
    .mutation(({ input }) => chartData(input.workbook, input)),
};
