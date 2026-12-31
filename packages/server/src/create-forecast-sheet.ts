import {
  blankOutline,
  blankPageSetup,
  type SheetWorkbook,
  sheetChartSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, withComputedValues } from './sheet-calc';
import type { ForecastPreview, ForecastSheetInput } from './sheet-forecast';
import { buildPreview } from './sheet-forecast-build-preview';

/** Create the Forecast sheet: live-formula table plus chart object. */
export function createForecastSheet(
  workbook: SheetWorkbook,
  input: ForecastSheetInput,
): { workbook: SheetWorkbook; sheetName: string; preview: ForecastPreview } {
  const { preview, timelineRange, valuesRange } = buildPreview(workbook, input);
  const copy = structuredClone(workbook);
  const sheetId = `sheet-${Date.now().toString(36)}`;
  let sheetName = 'Forecast';
  let suffix = 2;
  while (copy.sheetOrder.some((id) => copy.sheets[id]?.name === sheetName)) {
    sheetName = `Forecast ${suffix}`;
    suffix += 1;
  }
  const seasonality = Math.trunc(input.seasonality ?? 1);
  const completion = Math.trunc(input.dataCompletion ?? 1);
  const aggregation = Math.trunc(input.aggregation ?? 1);
  const confidence = input.confidenceLevel ?? 0.95;
  const cellData: Record<string, Record<string, { v?: CellValue; f?: string }>> = {};
  const put = (row: number, col: number, cell: { v?: CellValue; f?: string }) => {
    cellData[String(row)] ??= {};
    (cellData[String(row)] as Record<string, { v?: CellValue; f?: string }>)[String(col)] = cell;
  };
  ['Timeline', 'Actual', 'Forecast', 'Lower Confidence Bound', 'Upper Confidence Bound'].forEach(
    (header, col) => {
      put(0, col, { v: header });
    },
  );
  preview.timeline.forEach((t, i) => {
    const row = i + 1;
    put(row, 0, { v: t });
    const actual = preview.actual[i];
    if (actual !== null && actual !== undefined) put(row, 1, { v: actual });
    put(row, 2, {
      f: `FORECAST.ETS($A${row + 1},${valuesRange.a1},${timelineRange.a1},${seasonality},${completion},${aggregation})`,
      v: preview.forecast[i] ?? null,
    });
    put(row, 3, {
      f: `$C${row + 1}-FORECAST.ETS.CONFINT($A${row + 1},${valuesRange.a1},${timelineRange.a1},${confidence},${seasonality},${completion},${aggregation})`,
      v: preview.lower[i] ?? null,
    });
    put(row, 4, {
      f: `$C${row + 1}+FORECAST.ETS.CONFINT($A${row + 1},${valuesRange.a1},${timelineRange.a1},${confidence},${seasonality},${completion},${aggregation})`,
      v: preview.upper[i] ?? null,
    });
  });
  const lastRow = preview.timeline.length + 1;
  copy.sheets[sheetId] = {
    id: sheetId,
    name: sheetName,
    rowCount: Math.max(1000, lastRow),
    columnCount: 26,
    cellData,
    mergeData: [],
    rowData: {},
    columnData: {
      '0': { w: 140 },
      '1': { w: 110 },
      '2': { w: 110 },
      '3': { w: 170 },
      '4': { w: 170 },
    },
    conditionalFormats: [],
    tables: [],
    outline: blankOutline(),
    hyperlinks: [],
    pageSetup: blankPageSetup(),
    showFormulas: false,
    dataValidations: [],
    charts: [
      sheetChartSchema.parse({
        id: `chart-${Date.now().toString(36)}`,
        name: 'Forecast',
        type: input.chartType ?? 'line',
        title: 'Forecast',
        categoriesRef: `$A$2:$A$${lastRow}`,
        series: [
          { name: 'Actual', valuesRef: `$B$2:$B$${lastRow}` },
          { name: 'Forecast', valuesRef: `$C$2:$C$${lastRow}` },
          { name: 'Lower Confidence Bound', valuesRef: `$D$2:$D$${lastRow}` },
          { name: 'Upper Confidence Bound', valuesRef: `$E$2:$E$${lastRow}` },
        ],
      }),
    ],
  };
  copy.sheetOrder.push(sheetId);
  return { workbook: withComputedValues(copy), sheetName, preview };
}
