import JSZip from 'jszip';
import { builtinCellStyles } from '../../lib/sheet-cell-styles';
import type { SheetFormatPatch } from '../../lib/sheet-format';
import { columnIndex, type SheetCellStyle } from '../../lib/sheet-model';

/**
 * Named cell styles in OOXML (slice 15): definitions as
 * cellStyleXfs/cellStyles in xl/styles.xml plus cell xfId linkage
 * for assignments. ExcelJS writes direct formatting only, so export
 * post-processes its buffer with JSZip and import pre-parses the
 * same parts before ExcelJS reads values/direct formatting. The
 * exported helpers below are the minimal styles.xml primitives the
 * inject/parse passes share (docs/plans/sheet-cell-styles.md).
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function unescapeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Inner XML of a top-level styles.xml section, or null when absent. */
export function sectionInner(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (match) return match[1] as string;
  if (new RegExp(`<${tag}(?:\\s[^>]*)?/>`).test(xml)) return '';
  return null;
}

/** Split a section's inner XML into its top-level child elements. */
export function splitChildren(inner: string, tag: string): string[] {
  const children: string[] = [];
  const pattern = new RegExp(
    `<${tag}(?:\\s[^>]*)?/>|<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>`,
    'g',
  );
  for (const match of inner.matchAll(pattern)) children.push(match[0]);
  return children;
}

export function setAttr(element: string, name: string, value: string): string {
  const pattern = new RegExp(`\\b${name}="[^"]*"`);
  if (pattern.test(element)) return element.replace(pattern, `${name}="${escapeXml(value)}"`);
  // Insert before the closing > or /> of the opening tag.
  return element.replace(
    /^<([A-Za-z]+)((?:\s[^>]*?)?)(\/?)>/,
    `<$1$2 ${name}="${escapeXml(value)}"$3>`,
  );
}

export const BUILT_IN_NUM_FORMATS: Record<number, string> = {
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  12: '# ?/?',
  13: '# ??/??',
  14: 'mm-dd-yy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'm/d/yy h:mm',
  37: '#,##0 ;(#,##0)',
  38: '#,##0 ;[Red](#,##0)',
  39: '#,##0.00;(#,##0.00)',
  40: '#,##0.00;[Red](#,##0.00)',
  44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mmss.0',
  48: '##0.0E+0',
  49: '@',
};

const BUILTIN_NUM_FMT: Record<string, number> = {
  General: 0,
  '0': 1,
  '0.00': 2,
  '#,##0': 3,
  '#,##0.00': 4,
  '0%': 9,
  '0.00%': 10,
  '0.00E+00': 11,
  '# ?/?': 12,
  '# ??/??': 13,
  '@': 49,
};
const BUILTIN_NUM_FMT_PATTERN: Record<number, string> = Object.fromEntries(
  Object.entries(BUILTIN_NUM_FMT).map(([pattern, id]) => [id, pattern]),
);

function argb(hex: string): string {
  return `FF${hex.replace('#', '').toUpperCase()}`;
}
function hexFromArgb(value: string | undefined): string | undefined {
  if (!value || !/^[0-9a-fA-F]{8}$/.test(value)) return undefined;
  return `#${value.slice(2).toLowerCase()}`;
}
export function attr(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return match ? unescapeXml(match[1] as string) : undefined;
}
function sectionEntries(xml: string, section: string, entry: string): string[] {
  const sectionMatch = new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)</${section}>`).exec(xml);
  if (!sectionMatch) return [];
  const inner = sectionMatch[1] as string;
  return [
    ...inner.matchAll(new RegExp(`<${entry}\\b(?:[^>]*?/>|[^>]*>[\\s\\S]*?</${entry}>)`, 'g')),
  ].map((m) => m[0]);
}
export function worksheetPaths(workbookXml: string, relsXml: string): string[] {
  const targets = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(match[0], 'Id');
    const target = attr(match[0], 'Target');
    if (id && target) targets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''));
  }
  const paths: string[] = [];
  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const relId = attr(match[0], 'r:id');
    const target = relId ? targets.get(relId) : undefined;
    if (target) paths.push(target.startsWith('xl/') ? target : `xl/${target}`);
  }
  return paths;
}

function formatFromXf(
  xf: string,
  fonts: string[],
  fills: string[],
  borders: string[],
  numFmtPatterns: Map<number, string>,
): { format: SheetFormatPatch; protection?: SheetCellStyle['protection'] } {
  const format: SheetFormatPatch = {};
  const font = fonts[Number(attr(xf, 'fontId') ?? 0)] ?? '';
  if (/<b\s*\/>|<b>/.test(font)) format.bold = true;
  if (/<i\s*\/>|<i>/.test(font)) format.italic = true;
  if (/<strike/.test(font)) format.strikethrough = true;
  const size = /<sz val="([\d.]+)"/.exec(font);
  if (size) format.fontSize = Number(size[1]);
  const name = /<name val="([^"]*)"/.exec(font);
  if (name) format.fontFamily = unescapeXml(name[1] as string);
  const color = hexFromArgb(/<color[^>]*rgb="([0-9a-fA-F]{8})"/.exec(font)?.[1]);
  if (color) format.fontColor = color;
  const underline = /<u(?: val="([^"]*)")?\s*\/>/.exec(font);
  if (underline) {
    format.underline =
      underline[1] === 'double'
        ? 'double'
        : underline[1] === 'singleAccounting' || underline[1] === 'doubleAccounting'
          ? underline[1]
          : 'single';
  }
  const vertAlign = /<vertAlign val="(superscript|subscript)"/.exec(font);
  if (vertAlign) format.baseline = vertAlign[1] as 'superscript' | 'subscript';

  const fill = fills[Number(attr(xf, 'fillId') ?? 0)] ?? '';
  if (/patternType="solid"/.test(fill)) {
    const fg = hexFromArgb(/<fgColor[^>]*rgb="([0-9a-fA-F]{8})"/.exec(fill)?.[1]);
    if (fg) format.fillColor = fg;
  }

  const border = borders[Number(attr(xf, 'borderId') ?? 0)] ?? '';
  const edges: NonNullable<SheetFormatPatch['border']>['edges'] = {};
  let borderStyle: string | undefined;
  let borderColor: string | undefined;
  for (const [tag, edgeName] of [
    ['left', 'left'],
    ['right', 'right'],
    ['top', 'top'],
    ['bottom', 'bottom'],
  ] as const) {
    const edge = new RegExp(`<${tag} style="([^"]*)">([\\s\\S]*?)</${tag}>`).exec(border);
    if (!edge) continue;
    edges[edgeName] = true;
    borderStyle ??= edge[1];
    borderColor ??= hexFromArgb(/rgb="([0-9a-fA-F]{8})"/.exec(edge[2] as string)?.[1]);
  }
  const diagonal = /<diagonal style="([^"]*)">([\s\S]*?)<\/diagonal>/.exec(border);
  if (diagonal && /diagonalDown="1"/.test(border)) edges.diagonalDown = true;
  if (diagonal && /diagonalUp="1"/.test(border)) edges.diagonalUp = true;
  if (Object.keys(edges).length) {
    format.border = {
      edges,
      style: borderStyle as NonNullable<SheetFormatPatch['border']>['style'],
      color: borderColor,
    };
  }

  const numFmtId = Number(attr(xf, 'numFmtId') ?? 0);
  const pattern = numFmtPatterns.get(numFmtId) ?? BUILTIN_NUM_FMT_PATTERN[numFmtId];
  if (pattern && pattern !== 'General') format.numberFormat = pattern;

  const alignment = /<alignment\b([^>]*)\/>/.exec(xf)?.[1] ?? '';
  const horizontal = attr(alignment, 'horizontal');
  if (
    horizontal === 'left' ||
    horizontal === 'center' ||
    horizontal === 'right' ||
    horizontal === 'justify' ||
    horizontal === 'distributed' ||
    horizontal === 'fill' ||
    horizontal === 'centerContinuous'
  ) {
    format.horizontal = horizontal;
  }
  const vertical = attr(alignment, 'vertical');
  if (
    vertical === 'top' ||
    vertical === 'bottom' ||
    vertical === 'justify' ||
    vertical === 'distributed'
  ) {
    format.vertical = vertical;
  } else if (vertical === 'center') format.vertical = 'middle';
  if (attr(alignment, 'wrapText') === '1') format.wrap = true;
  if (attr(alignment, 'shrinkToFit') === '1') format.shrinkToFit = true;
  const indent = attr(alignment, 'indent');
  if (indent) format.indent = Number(indent);
  const rotation = attr(alignment, 'textRotation');
  if (rotation === '255') format.orientation = 'vertical';
  else if (rotation && rotation !== '0') {
    const value = Number(rotation);
    format.orientation = value > 90 ? 90 - value : value;
  }
  if (attr(alignment, 'readingOrder') === '2') format.textDirection = 'rtl';
  if (attr(alignment, 'readingOrder') === '1') format.textDirection = 'ltr';

  const protectionTag = /<protection\b([^>]*)\/>/.exec(xf)?.[1];
  const protection = protectionTag
    ? {
        locked: attr(protectionTag, 'locked') !== '0',
        hidden: attr(protectionTag, 'hidden') === '1',
      }
    : undefined;
  return { format, protection };
}

export async function readCellStylesFromXlsx(buffer: Buffer): Promise<{
  cellStyles: SheetCellStyle[];
  assignmentsBySheetIndex: Record<number, Record<string, string>>;
}> {
  const empty = { cellStyles: [], assignmentsBySheetIndex: {} };
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    return empty;
  }
  const stylesFile = zip.file('xl/styles.xml');
  if (!stylesFile) return empty;
  const stylesXml = await stylesFile.async('string');
  const fonts = sectionEntries(stylesXml, 'fonts', 'font');
  const fills = sectionEntries(stylesXml, 'fills', 'fill');
  const borders = sectionEntries(stylesXml, 'borders', 'border');
  const cellStyleXfs = sectionEntries(stylesXml, 'cellStyleXfs', 'xf');
  const cellXfs = sectionEntries(stylesXml, 'cellXfs', 'xf');
  const numFmtPatterns = new Map<number, string>();
  for (const entry of sectionEntries(stylesXml, 'numFmts', 'numFmt')) {
    const id = attr(entry, 'numFmtId');
    const code = attr(entry, 'formatCode');
    if (id && code) numFmtPatterns.set(Number(id), code);
  }
  const catalogue = new Map(builtinCellStyles().map((s) => [s.name.toLowerCase(), s]));
  const cellStyles: SheetCellStyle[] = [];
  const nameByStyleXf = new Map<number, string>();
  for (const entry of sectionEntries(stylesXml, 'cellStyles', 'cellStyle')) {
    const name = attr(entry, 'name');
    const xfId = Number(attr(entry, 'xfId') ?? -1);
    if (!name || !cellStyleXfs[xfId]) continue;
    nameByStyleXf.set(xfId, name);
    const { format, protection } = formatFromXf(
      cellStyleXfs[xfId] as string,
      fonts,
      fills,
      borders,
      numFmtPatterns,
    );
    const isDefaultNormal =
      name === 'Normal' &&
      !protection &&
      Object.keys(format).every((key) => key === 'fontFamily' || key === 'fontSize');
    if (isDefaultNormal) continue;
    const known = catalogue.get(name.toLowerCase());
    cellStyles.push({
      name,
      builtIn: known ? true : undefined,
      category: known?.category ?? 'Custom',
      format,
      protection,
    });
  }

  const assignmentsBySheetIndex: Record<number, Record<string, string>> = {};
  const workbookXml = (await zip.file('xl/workbook.xml')?.async('string')) ?? '';
  const relsXml = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) ?? '';
  const partPaths = worksheetPaths(workbookXml, relsXml);
  for (const [index, partPath] of partPaths.entries()) {
    const part = zip.file(partPath);
    if (!part) continue;
    const sheetXml = await part.async('string');
    const assignments: Record<string, string> = {};
    for (const match of sheetXml.matchAll(/<c\b([^>]*?)\/?>/g)) {
      const ref = attr(match[1] as string, 'r');
      const s = attr(match[1] as string, 's');
      if (!ref || s === undefined) continue;
      const xf = cellXfs[Number(s)];
      if (!xf) continue;
      const styleName = nameByStyleXf.get(Number(attr(xf, 'xfId') ?? -1));
      if (!styleName || styleName === 'Normal') continue;
      const refMatch = /^([A-Z]+)(\d+)$/.exec(ref);
      if (!refMatch) continue;
      assignments[`${Number(refMatch[2]) - 1},${columnIndex(refMatch[1] as string)}`] = styleName;
    }
    if (Object.keys(assignments).length) assignmentsBySheetIndex[index] = assignments;
  }
  return { cellStyles, assignmentsBySheetIndex };
}
