import { formatA1Range } from '@dockflow/lib/sheet/format-a1-range';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import type { ListedHyperlink, SetHyperlinkInput } from '@dockflow/lib/sheet/sheet-links';
import { clone } from '@dockflow/lib/sheet/sheet-links-clone';
import { intersects } from '@dockflow/lib/sheet/sheet-links-intersects';
import { normalizeTarget } from '@dockflow/lib/sheet/sheet-links-normalize-target';
import { pickSheet } from '@dockflow/lib/sheet/sheet-links-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-links-require-range';
import type {
  SheetHyperlink,
  SheetWorkbook,
  SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';

/** Excel hyperlink style merged over the cell's existing style. */
function applyLinkStyle(sheet: SheetWorksheet, range: SheetRange, display: string): void {
  for (let r = range.startRow; r <= range.endRow; r++) {
    sheet.cellData[String(r)] ??= {};
    const row = sheet.cellData[String(r)] as Record<
      string,
      SheetWorksheet['cellData'][string][string]
    >;
    for (let c = range.startColumn; c <= range.endColumn; c++) {
      const cell = row[String(c)] ?? {};
      const single = range.startRow === range.endRow && range.startColumn === range.endColumn;
      if (single || cell.v === undefined || cell.v === null || cell.v === '') {
        if (!cell.f) {
          cell.v = display;
          cell.t = 1;
        }
      }
      const style =
        typeof cell.s === 'object' && cell.s ? { ...(cell.s as Record<string, unknown>) } : {};
      style.cl = { rgb: '#0563c1' };
      style.ul = { s: 1, t: 12 };
      cell.s = style;
      row[String(c)] = cell;
    }
  }
}

/** Insert or edit a hyperlink; intersecting links are replaced. */
export function setHyperlink(
  workbook: SheetWorkbook,
  input: SetHyperlinkInput,
): { workbook: SheetWorkbook; link: ListedHyperlink } {
  const next = clone(workbook);
  const sheet = pickSheet(next, input.sheetName);
  const range = requireRange(input.range);
  const normalized = normalizeTarget(next, sheet, input);
  const display = input.display?.trim() || undefined;
  const link: SheetHyperlink = {
    range,
    kind: normalized.kind,
    target: normalized.target,
    ...(display ? { display } : {}),
    ...(input.tooltip?.trim() ? { tooltip: input.tooltip.trim() } : {}),
    ...(normalized.location ? { location: normalized.location } : {}),
  };
  sheet.hyperlinks = sheet.hyperlinks.filter((l) => !intersects(l.range, range));
  sheet.hyperlinks.push(link);
  applyLinkStyle(sheet, range, display ?? normalized.target);
  return {
    workbook: next,
    link: { ...link, sheet: sheet.name, ref: formatA1Range(range), source: 'inserted' },
  };
}
