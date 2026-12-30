import type { SheetWorkbook } from '@/lib/sheet-model';

export function removeDefinedName(
  workbook: SheetWorkbook,
  name: string,
  scopeSheetId?: string,
): SheetWorkbook {
  return {
    ...workbook,
    definedNames: workbook.definedNames.filter(
      (n) => !(n.name === name && (n.scopeSheetId ?? '') === (scopeSheetId ?? '')),
    ),
  };
}
