import { type SheetPageSetup, sheetPageSetupSchema } from './sheet-schemas';

export const blankPageSetup = (): SheetPageSetup => sheetPageSetupSchema.parse({});
