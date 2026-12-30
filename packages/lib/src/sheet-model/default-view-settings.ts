import { type SheetViewSettings, sheetViewSettingsSchema } from './workbook-schemas';

export const defaultViewSettings = (): SheetViewSettings => sheetViewSettingsSchema.parse({});
