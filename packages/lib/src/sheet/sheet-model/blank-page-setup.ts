import {
  type SheetPageSetup,
  sheetPageSetupSchema,
} from '@dockflow/lib/sheet/sheet-model/sheet-schemas';

export const blankPageSetup = (): SheetPageSetup => sheetPageSetupSchema.parse({});
