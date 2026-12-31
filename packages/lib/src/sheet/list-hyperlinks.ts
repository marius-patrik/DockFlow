import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { formatA1Range } from '@dockflow/lib/sheet/format-a1-range';
import type { ListedHyperlink } from '@dockflow/lib/sheet/sheet-links';
import { normalizeTarget } from '@dockflow/lib/sheet/sheet-links-normalize-target';
import { pickSheet } from '@dockflow/lib/sheet/sheet-links-pick-sheet';
import type { SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';

/** Parse `=HYPERLINK("target","friendly")` formula links. */
function formulaLink(cell: {
  f?: string | undefined;
}): { target: string; display?: string | undefined } | null {
  if (!cell.f) return null;
  const match = /^=\s*HYPERLINK\(\s*"((?:[^"]|"")*)"\s*(?:,\s*"((?:[^"]|"")*)"\s*)?\)\s*$/i.exec(
    cell.f,
  );
  if (!match) return null;
  return {
    target: (match[1] as string).replace(/""/g, '"'),
    ...(match[2] ? { display: (match[2] as string).replace(/""/g, '"') } : {}),
  };
}

function listedFromFormula(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  row: number,
  column: number,
  target: string,
  display?: string | undefined,
): ListedHyperlink | null {
  try {
    const normalized = normalizeTarget(workbook, sheet, { target });
    const range = { startRow: row, startColumn: column, endRow: row, endColumn: column };
    return {
      range,
      kind: normalized.kind,
      target: normalized.target,
      ...(display ? { display } : {}),
      ...(normalized.location ? { location: normalized.location } : {}),
      sheet: sheet.name,
      ref: formatA1Range(range),
      source: 'formula',
    };
  } catch (error) {
    ignoreCaughtError(
      'parse formula hyperlink',
      error,
      'an unparseable formula hyperlink is not listed',
    );
    return null;
  }
}

/** Every hyperlink in the workbook (or one sheet), inserted + formula. */
export function listHyperlinks(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined } = {},
): { links: ListedHyperlink[] } {
  const sheets = input.sheetName
    ? [pickSheet(workbook, input.sheetName)]
    : workbook.sheetOrder
        .map((id) => workbook.sheets[id])
        .filter((s): s is SheetWorksheet => Boolean(s));
  const links: ListedHyperlink[] = [];
  for (const sheet of sheets) {
    for (const link of sheet.hyperlinks ?? []) {
      links.push({
        ...link,
        sheet: sheet.name,
        ref: formatA1Range(link.range),
        source: 'inserted',
      });
    }
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        const found = formulaLink(cell);
        if (!found) continue;
        const listed = listedFromFormula(
          workbook,
          sheet,
          Number(rowKey),
          Number(colKey),
          found.target,
          found.display,
        );
        if (listed) links.push(listed);
      }
    }
  }
  return { links };
}
