import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Excel sheet-name rules; returns an error message or null. */
export function sheetNameError(
  workbook: SheetWorkbook,
  name: string,
  exceptId?: string,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Sheet name cannot be empty';
  if (trimmed.length > 31) return 'Sheet name cannot exceed 31 characters';
  if (/[\\/?*[\]:]/.test(trimmed)) return 'Sheet name cannot contain \\ / ? * [ ] :';
  if (/^history$/i.test(trimmed)) return '“History” is a reserved sheet name';
  const clash = Object.values(workbook.sheets).some(
    (s) => s.id !== exceptId && s.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (clash) return `A sheet named “${trimmed}” already exists`;
  return null;
}
