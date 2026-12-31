import { listHyperlinks } from '@dockflow/lib/sheet/list-hyperlinks';
import type { HyperlinkAction, ListedHyperlink } from '@dockflow/lib/sheet/sheet-links';
import { intersects } from '@dockflow/lib/sheet/sheet-links-intersects';
import { parsePlace } from '@dockflow/lib/sheet/sheet-links-parse-place';
import { pickSheet } from '@dockflow/lib/sheet/sheet-links-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-links-require-range';
import type {
  SheetHyperlink,
  SheetWorkbook,
  SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';

function actionFor(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  link: SheetHyperlink,
): HyperlinkAction {
  switch (link.kind) {
    case 'web':
      return { type: 'openUrl', url: link.target };
    case 'email': {
      const [address, query] = link.target.replace(/^mailto:/i, '').split('?') as [string, string?];
      const subject = query ? new URLSearchParams(query).get('subject') : null;
      return { type: 'email', address, ...(subject ? { subject } : {}) };
    }
    case 'place': {
      const name = workbook.definedNames.find(
        (d) => d.name.toLowerCase() === link.target.toLowerCase(),
      );
      const place = parsePlace(workbook, sheet, name ? name.refersTo : link.target);
      if (!place) throw new Error(`Hyperlink place not found: ${link.target}`);
      return { type: 'place', sheet: place.sheet.name, ref: place.ref };
    }
    case 'newDocument':
      return { type: 'newDocument', name: link.target };
    case 'file': {
      if (link.location) {
        const bang = link.location.lastIndexOf('!');
        if (bang > 0) {
          return {
            type: 'externalWorkbook',
            workbook: link.target,
            sheet: link.location.slice(0, bang).replace(/^'|'$/g, '').replace(/''/g, "'"),
            ref: link.location.slice(bang + 1).replace(/\$/g, ''),
          };
        }
      }
      return { type: 'file', path: link.target };
    }
  }
}

/** Follow the hyperlink covering a cell to its typed action. */
export function resolveHyperlink(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; cell: string },
): { action: HyperlinkAction; link: ListedHyperlink } {
  const sheet = pickSheet(workbook, input.sheetName);
  const at = requireRange(input.cell);
  const link = listHyperlinks(workbook, { sheetName: sheet.name }).links.find((l) =>
    intersects(l.range, at),
  );
  if (!link) throw new Error(`No hyperlink at ${input.cell}`);
  return { action: actionFor(workbook, sheet, link), link };
}
