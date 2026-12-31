import {
  type SheetReviewSettings,
  sheetReviewSettingsSchema,
} from '@dockflow/lib/sheet/sheet-model/workbook-schemas';

export const defaultReviewSettings = (): SheetReviewSettings => sheetReviewSettingsSchema.parse({});
