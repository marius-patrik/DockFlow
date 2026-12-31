import { DANGEROUS_SCHEME, EMAIL_RE, type NormalizedTarget } from '@dockflow/lib/sheet/sheet-links';
import { definedNameOf } from '@dockflow/lib/sheet/sheet-links-defined-name-of';
import { inferKind } from '@dockflow/lib/sheet/sheet-links-infer-kind';
import { parsePlace } from '@dockflow/lib/sheet/sheet-links-parse-place';
import { quoteSheetName } from '@dockflow/lib/sheet/sheet-links-quote-sheet-name';
import type {
  SheetHyperlinkKind,
  SheetWorkbook,
  SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';

export function normalizeTarget(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  input: { kind?: SheetHyperlinkKind | undefined; target: string; subject?: string | undefined },
): NormalizedTarget {
  const raw = input.target.trim();
  if (!raw) throw new Error('Hyperlink target is empty');
  if (DANGEROUS_SCHEME.test(raw)) throw new Error(`Refused hyperlink scheme: ${raw}`);
  const kind = input.kind ?? inferKind(workbook, sheet, raw);
  switch (kind) {
    case 'web': {
      const url = /^www\./i.test(raw) ? `https://${raw}` : raw;
      if (!/^(https?|ftp):\/\/[^\s]+$/i.test(url)) throw new Error(`Invalid web address: ${raw}`);
      return { kind, target: url };
    }
    case 'email': {
      const address = raw.replace(/^mailto:/i, '').split('?')[0] as string;
      if (!EMAIL_RE.test(address)) throw new Error(`Invalid e-mail address: ${raw}`);
      const subject = input.subject?.trim();
      return {
        kind,
        target: subject
          ? `mailto:${address}?subject=${encodeURIComponent(subject)}`
          : `mailto:${address}`,
      };
    }
    case 'place': {
      const name = definedNameOf(workbook, raw);
      if (name) return { kind, target: name };
      const place = parsePlace(workbook, sheet, raw);
      if (!place) throw new Error(`Hyperlink place not found: ${raw}`);
      return { kind, target: `${quoteSheetName(place.sheet.name)}!${place.ref}` };
    }
    case 'newDocument': {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) throw new Error(`Invalid document name: ${raw}`);
      return { kind, target: raw };
    }
    case 'file': {
      // External workbook cell: Book.xlsx#Sheet!A1 or [Book.xlsx]Sheet!A1.
      const bracket = /^\[([^\]]+)\](.+)$/.exec(raw);
      if (bracket) return { kind, target: bracket[1] as string, location: bracket[2] as string };
      const hash = raw.indexOf('#');
      if (hash > 0 && raw.slice(hash + 1).includes('!')) {
        return { kind, target: raw.slice(0, hash), location: raw.slice(hash + 1) };
      }
      return { kind, target: raw };
    }
  }
}
