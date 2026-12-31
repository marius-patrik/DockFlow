import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';

export type DefinedName = SheetWorkbook['definedNames'][number];

export type ConditionalFormat = SheetWorksheet['conditionalFormats'][number];

export type DataValidation = SheetWorksheet['dataValidations'][number];
