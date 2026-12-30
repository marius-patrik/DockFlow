import { type SheetReviewSettings, sheetReviewSettingsSchema } from './workbook-schemas';

export const defaultReviewSettings = (): SheetReviewSettings => sheetReviewSettingsSchema.parse({});
