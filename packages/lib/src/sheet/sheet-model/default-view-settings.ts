import {
  type SheetViewSettings,
  sheetViewSettingsSchema,
} from '@dockflow/lib/sheet/sheet-model/workbook-schemas';

export const defaultViewSettings = (): SheetViewSettings => sheetViewSettingsSchema.parse({});
