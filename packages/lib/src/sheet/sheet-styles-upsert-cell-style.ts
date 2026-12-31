import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import { patchFromStyleObject } from '@dockflow/lib/sheet/patch-from-style-object';
import type { SheetFormatPatch } from '@dockflow/lib/sheet/sheet-format';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';

function captureFromRange(
  workbook: SheetWorkbook,
  sheetName: string | undefined,
  range: string,
): SheetFormatPatch {
  const parsed = parseA1Range(range);
  if (!parsed) throw new Error(`Invalid range: ${range}`);
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  const cell = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  if (!cell?.s) return {};
  const resolved =
    typeof cell.s === 'string'
      ? ((workbook.styles[cell.s] as Record<string, unknown> | undefined) ?? {})
      : cell.s;
  return patchFromStyleObject(resolved);
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    category?: string | undefined;
    patch?: SheetFormatPatch | undefined;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
    fromRange?: string | undefined;
    sheetName?: string | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = options.name.trim();
  if (!name) throw new Error('Style name is required');
  const patch =
    options.patch ??
    (options.fromRange
      ? captureFromRange(workbook, options.sheetName, options.fromRange)
      : undefined);
  if (!patch) throw new Error('Provide a format patch or a source range');
  const next = clone(workbook);
  const entry: SheetCellStyle = {
    name,
    ...(options.category ? { category: options.category } : {}),
    patch: patch as Record<string, unknown>,
    format: patch as SheetCellStyle['format'],
    ...(options.protection ? { protection: options.protection } : {}),
  };
  const index = next.cellStyles.findIndex((c) => sameName(c.name, name));
  if (index >= 0) next.cellStyles[index] = entry;
  else next.cellStyles.push(entry);
  return { workbook: next, style: entry };
}
