import { EMAIL_RE } from '@dockflow/lib/sheet/sheet-links';
import { definedNameOf } from '@dockflow/lib/sheet/sheet-links-defined-name-of';
import { parsePlace } from '@dockflow/lib/sheet/sheet-links-parse-place';
import type {
  SheetHyperlinkKind,
  SheetWorkbook,
  SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';

export function inferKind(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  raw: string,
): SheetHyperlinkKind {
  if (/^mailto:/i.test(raw) || EMAIL_RE.test(raw)) return 'email';
  if (/^(https?|ftp):\/\//i.test(raw) || /^www\./i.test(raw)) return 'web';
  if (
    raw.startsWith('#') ||
    parsePlace(workbook, sheet, raw) ||
    definedNameOf(workbook, raw) ||
    // Sheet!A1 shape with an unknown sheet is a broken place link,
    // not a file path (external-workbook forms carry [] or #).
    /^'?[^'!#[\]]+'?![A-Za-z]{1,3}\d+$/.test(raw)
  )
    return 'place';
  return 'file';
}
