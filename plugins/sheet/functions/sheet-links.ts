import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { formatA1Range } from './format-a1-range';
import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import type {
  SheetHyperlink,
  SheetHyperlinkKind,
  SheetWorkbook,
  SheetWorksheet,
} from './sheet-model';

/**
 * Insert > Links engine (.agents/notes/requirements/sheet-links-symbols.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * A hyperlink covers a range on one sheet; following it resolves to a
 * typed action the client performs (open URL, mail, jump, file).
 */

export interface ListedHyperlink extends SheetHyperlink {
  sheet: string;
  /** A1 ref of the covered range, e.g. B2 or B2:C3. */
  ref: string;
  source: 'inserted' | 'formula';
}

export type HyperlinkAction =
  | { type: 'openUrl'; url: string }
  | { type: 'email'; address: string; subject?: string | undefined }
  | { type: 'place'; sheet: string; ref: string }
  | { type: 'file'; path: string; location?: string | undefined }
  | { type: 'externalWorkbook'; workbook: string; sheet: string; ref: string }
  | { type: 'newDocument'; name: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DANGEROUS_SCHEME = /^(javascript|data|vbscript|blob):/i;
const MAX_LINK_CELLS = 10_000;

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function pickSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet =
    (sheetName &&
      Object.values(workbook.sheets).find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
      )) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  sheet.hyperlinks ??= [];
  return sheet;
}

function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  const cells = (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1);
  if (cells > MAX_LINK_CELLS) throw new Error(`Hyperlink range too large: ${text}`);
  return range;
}

function intersects(a: SheetRange, b: SheetRange): boolean {
  return (
    a.startRow <= b.endRow &&
    b.startRow <= a.endRow &&
    a.startColumn <= b.endColumn &&
    b.startColumn <= a.endColumn
  );
}

function quoteSheetName(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

/** Parse `Sheet!A1`, `'My Sheet'!A1:B2` or a bare `A1` place target. */
function parsePlace(
  workbook: SheetWorkbook,
  currentSheet: SheetWorksheet,
  target: string,
): { sheet: SheetWorksheet; ref: string } | null {
  const text = target.replace(/^#/, '').trim();
  const bang = text.lastIndexOf('!');
  let sheet = currentSheet;
  let refText = text;
  if (bang >= 0) {
    const rawName = text.slice(0, bang).replace(/^'|'$/g, '').replace(/''/g, "'");
    refText = text.slice(bang + 1);
    const found = Object.values(workbook.sheets).find(
      (s) => s.name.toLowerCase() === rawName.toLowerCase(),
    );
    if (!found) return null;
    sheet = found;
  }
  const range = parseA1Range(refText.replace(/\$/g, ''));
  if (!range) return null;
  return { sheet, ref: formatA1Range(range) };
}

function definedNameOf(workbook: SheetWorkbook, target: string): string | null {
  const found = workbook.definedNames.find(
    (d) => d.name.toLowerCase() === target.replace(/^#/, '').trim().toLowerCase(),
  );
  return found ? found.name : null;
}

interface NormalizedTarget {
  kind: SheetHyperlinkKind;
  target: string;
  location?: string | undefined;
}

function inferKind(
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

function normalizeTarget(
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

export interface SetHyperlinkInput {
  sheetName?: string | undefined;
  range: string;
  kind?: SheetHyperlinkKind | undefined;
  target: string;
  display?: string | undefined;
  tooltip?: string | undefined;
  subject?: string | undefined;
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

/** Remove hyperlinks intersecting a range (all on the sheet if omitted). */
export function removeHyperlinks(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range?: string | undefined } = {},
): { workbook: SheetWorkbook; removed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, input.sheetName);
  const before = sheet.hyperlinks.length;
  if (input.range) {
    const range = requireRange(input.range);
    sheet.hyperlinks = sheet.hyperlinks.filter((l) => !intersects(l.range, range));
  } else {
    sheet.hyperlinks = [];
  }
  return { workbook: next, removed: before - sheet.hyperlinks.length };
}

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

/**
 * Auto-hyperlink detection: text cells whose whole value is a URL or
 * e-mail address become links (Excel typing behaviour, applied to
 * existing content). Cells already linked or holding formulas skip.
 */
export function detectHyperlinks(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range?: string | undefined } = {},
): { workbook: SheetWorkbook; created: number } {
  let next = clone(workbook);
  const sheetName = pickSheet(next, input.sheetName).name;
  const bounds = input.range ? requireRange(input.range) : null;
  const sheet = pickSheet(next, sheetName);
  let created = 0;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    for (const [colKey, cell] of Object.entries(cols)) {
      const row = Number(rowKey);
      const column = Number(colKey);
      if (
        bounds &&
        (row < bounds.startRow ||
          row > bounds.endRow ||
          column < bounds.startColumn ||
          column > bounds.endColumn)
      )
        continue;
      if (cell.f || typeof cell.v !== 'string') continue;
      const text = cell.v.trim();
      const isUrl = /^(https?|ftp):\/\/[^\s]+$/i.test(text) || /^www\.[^\s]+\.[^\s]+$/i.test(text);
      if (!isUrl && !EMAIL_RE.test(text)) continue;
      const at = { startRow: row, startColumn: column, endRow: row, endColumn: column };
      if ((pickSheet(next, sheetName).hyperlinks ?? []).some((l) => intersects(l.range, at)))
        continue;
      next = setHyperlink(next, {
        sheetName,
        range: formatA1Range(at),
        target: text,
        display: text,
      }).workbook;
      created++;
    }
  }
  return { workbook: next, created };
}
