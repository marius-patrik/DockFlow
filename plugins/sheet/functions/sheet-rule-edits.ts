import { formatA1Range } from '@/lib/format-a1-range';
import { isValidDefinedName, type SheetWorkbook, type SheetWorksheet } from '@/lib/sheet-model';

export type DefinedName = SheetWorkbook['definedNames'][number];
export type ConditionalFormat = SheetWorksheet['conditionalFormats'][number];
export type DataValidation = SheetWorksheet['dataValidations'][number];

/** Add or replace a defined name (same name + scope replaces, Excel-style). */
export function upsertDefinedName(
  workbook: SheetWorkbook,
  entry: DefinedName,
): SheetWorkbook | null {
  if (!isValidDefinedName(entry.name) || !entry.refersTo.trim()) return null;
  const rest = workbook.definedNames.filter(
    (n) =>
      !(
        n.name.toLowerCase() === entry.name.toLowerCase() &&
        (n.scopeSheetId ?? '') === (entry.scopeSheetId ?? '')
      ),
  );
  return { ...workbook, definedNames: [...rest, entry] };
}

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

/**
 * Create names from selection: top-row labels become workbook names for the
 * data below them (Excel "Create Names from Selection", top row option).
 * Labels are sanitised to valid defined names; invalid/duplicate skipped.
 */
export function createNamesFromTopRow(
  workbook: SheetWorkbook,
  sheetId: string,
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number },
): { workbook: SheetWorkbook; created: string[] } {
  const sheet = workbook.sheets[sheetId];
  if (!sheet || range.endRow <= range.startRow) return { workbook, created: [] };
  let next = workbook;
  const created: string[] = [];
  for (let col = range.startColumn; col <= range.endColumn; col++) {
    const label = sheet.cellData[String(range.startRow)]?.[String(col)]?.v;
    if (typeof label !== 'string' || !label.trim()) continue;
    const name = label.trim().replace(/[^A-Za-z0-9_.?]/g, '_');
    if (!isValidDefinedName(name)) continue;
    const refersTo = `'${sheet.name.replace(/'/g, "''")}'!${formatA1Range({
      startRow: range.startRow + 1,
      startColumn: col,
      endRow: range.endRow,
      endColumn: col,
    })}`;
    const updated = upsertDefinedName(next, { name, refersTo });
    if (updated) {
      next = updated;
      created.push(name);
    }
  }
  return { workbook: next, created };
}

function withSheet(
  workbook: SheetWorkbook,
  sheetId: string,
  patch: Partial<SheetWorksheet>,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return { ...workbook, sheets: { ...workbook.sheets, [sheetId]: { ...sheet, ...patch } } };
}

export function addConditionalFormat(
  workbook: SheetWorkbook,
  sheetId: string,
  rule: ConditionalFormat,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  const priority = sheet.conditionalFormats.reduce((m, r) => Math.max(m, r.priority), 0) + 1;
  return withSheet(workbook, sheetId, {
    conditionalFormats: [...sheet.conditionalFormats, { ...rule, priority }],
  });
}

export function removeConditionalFormat(
  workbook: SheetWorkbook,
  sheetId: string,
  index: number,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return withSheet(workbook, sheetId, {
    conditionalFormats: sheet.conditionalFormats.filter((_, i) => i !== index),
  });
}

export function clearConditionalFormats(workbook: SheetWorkbook, sheetId: string): SheetWorkbook {
  return withSheet(workbook, sheetId, { conditionalFormats: [] });
}

export function addDataValidation(
  workbook: SheetWorkbook,
  sheetId: string,
  rule: DataValidation,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return withSheet(workbook, sheetId, {
    dataValidations: [...sheet.dataValidations, rule],
  });
}

export function removeDataValidation(
  workbook: SheetWorkbook,
  sheetId: string,
  index: number,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return withSheet(workbook, sheetId, {
    dataValidations: sheet.dataValidations.filter((_, i) => i !== index),
  });
}
