import { type SheetCalculation, sheetCalculationSchema } from './workbook-schemas';

export const defaultCalculation = (): SheetCalculation => sheetCalculationSchema.parse({});
