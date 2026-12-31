import {
  type SheetCalculation,
  sheetCalculationSchema,
} from '@dockflow/lib/sheet/sheet-model/workbook-schemas';

export const defaultCalculation = (): SheetCalculation => sheetCalculationSchema.parse({});
