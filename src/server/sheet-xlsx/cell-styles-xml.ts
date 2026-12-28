import JSZip from 'jszip';
import { builtinCellStyles, listCellStyles } from '../../lib/sheet-cell-styles';
import type { SheetFormatPatch } from '../../lib/sheet-format';
import {
  columnIndex,
  columnLetters,
  type SheetCellStyle,
  type SheetWorkbook,
} from '../../lib/sheet-model';

/**
 * Named cell styles in OOXML (docs/plans/sheet-cell-styles.md):
 * definitions as cellStyleXfs/cellStyles in xl/styles.xml plus cell
 * xfId linkage for assignments. ExcelJS writes direct formatting
 * only, so export post-processes its buffer with JSZip and import
 * pre-parses the same parts before ExcelJS reads values/direct
 * formatting. The minimal styles.xml helpers (escapeXml,
 * sectionInner, splitChildren, attr, setAttr, worksheetPaths) are
 * shared with inject-cell-styles-into-xlsx / parse-cell-styles-from-xlsx.
 */
import JSZip from 'jszip';
import { builtinCellStyles, listCellStyles } from '../../lib/sheet-cell-styles';
import type { SheetFormatPatch } from '../../lib/sheet-format';
import {
  columnIndex,
  columnLetters,
  type SheetCellStyle,
  type SheetWorkbook,
} from '../../lib/sheet-model';

/**
 * Minimal OOXML styles.xml helpers for named cell styles
 * (docs/plans/sheet-cell-styles.md). ExcelJS has no named-style API,
 * so definitions and cell linkage are read/written as styles.xml
 * `cellStyleXfs`/`cellStyles` plus `xfId` on `cellXfs` entries.
 *
 * Named cell styles in OOXML (slice 15): definitions as
 * cellStyleXfs/cellStyles in xl/styles.xml plus cell xfId linkage
 * for assignments. ExcelJS writes direct formatting only, so export
 * post-processes its buffer with JSZip and import pre-parses the
 * same parts before ExcelJS reads values/direct formatting.
 * same parts before ExcelJS reads values/direct formatting. The
 * exported helpers below are the minimal styles.xml primitives the
 * inject/parse passes share (docs/plans/sheet-cell-styles.md).
 * Named cell styles in OOXML (slice 15, docs/plans/sheet-cell-styles.md):
 * xfId linkage for assignments. ExcelJS has no named-style API and
 * writes direct formatting only, so export post-processes its buffer
 * with JSZip and import pre-parses the same parts before ExcelJS reads
 * values/direct formatting. The exported helpers are shared with the
 * inject/parse cell-style modules.
 */

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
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

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
function escapeAttr(value: string): string {
  return escapeXml(value);
}

const escapeAttr = escapeXml;

export function unescapeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const unescapeAttr = unescapeXml;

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

/** Worksheet file paths in workbook sheet order. */
export function worksheetPaths(workbookXml: string, relsXml: string): string[] {
  const relTargets = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(match[0], 'Id');
    const target = attr(match[0], 'Target');
    if (id && target) relTargets.set(id, target);
  }
  const paths: string[] = [];
  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const relId = attr(match[0], 'r:id');
    const target = relId ? relTargets.get(relId) : undefined;
    if (!target) continue;
    const bare = target.replace(/^\//, '');
    paths.push(bare.startsWith('xl/') ? bare : `xl/${bare}`);
  }
  return paths;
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
  ['General']: 0,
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
function escapeAttr(value: string): string {
  return escapeXml(value);
}
function unescapeAttr(value: string): string {
  return unescapeXml(value);
}
/** Worksheet part paths in workbook order, via workbook.xml + rels. */
const sheetPartPaths = worksheetPaths;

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

function replaceSection(xml: string, section: string, entries: string[]): string {
  const body = `<${section} count="${entries.length}">${entries.join('')}</${section}>`;
  const pattern = new RegExp(`<${section}\\b(?:[^>]*?/>|[^>]*>[\\s\\S]*?</${section}>)`);
  if (pattern.test(xml)) return xml.replace(pattern, body);
  if (section === 'numFmts') return xml.replace(/<fonts\b/, `${body}<fonts`);
  if (section === 'cellStyles') return xml.replace(/<\/cellXfs>/, `</cellXfs>${body}`);
  return xml;
}

function appendUnique(entries: string[], entry: string): number {
  const existing = entries.indexOf(entry);
  if (existing >= 0) return existing;
  entries.push(entry);
  return entries.length - 1;
}

function fontXml(format: SheetFormatPatch): string | null {
  const parts: string[] = [];
  if (format.bold) parts.push('<b/>');
  if (format.italic) parts.push('<i/>');
  if (format.strikethrough) parts.push('<strike/>');
  if (format.fontSize) parts.push(`<sz val="${format.fontSize}"/>`);
  if (format.fontColor) parts.push(`<color rgb="${argb(format.fontColor)}"/>`);
  if (format.fontFamily) parts.push(`<name val="${escapeXml(format.fontFamily)}"/>`);
  if (format.underline && format.underline !== 'none') {
    const val =
      format.underline === 'single'
        ? ''
        : ` val="${format.underline === 'double' ? 'double' : format.underline}"`;
    parts.push(`<u${val}/>`);
  }
  if (format.baseline === 'superscript' || format.baseline === 'subscript') {
    parts.push(`<vertAlign val="${format.baseline}"/>`);
  }
  return parts.length ? `<font>${parts.join('')}</font>` : null;
}

function fillXml(format: SheetFormatPatch): string | null {
  if (!format.fillColor) return null;
  const color = argb(format.fillColor);
  return `<fill><patternFill patternType="solid"><fgColor rgb="${color}"/><bgColor rgb="${color}"/></patternFill></fill>`;
}

function borderXml(format: SheetFormatPatch): string | null {
  const border = format.border;
  if (!border || border.preset === 'none') return null;
  const edges = border.edges ?? {
    top: border.preset !== 'bottom',
    bottom: border.preset !== 'top',
    left: border.preset === 'all' || border.preset === 'outside' || border.preset === 'left',
    right: border.preset === 'all' || border.preset === 'outside' || border.preset === 'right',
  };
  if (border.preset === 'bottom') {
    edges.top = false;
    edges.left = false;
    edges.right = false;
    edges.bottom = true;
  }
  if (border.preset === 'top') {
    edges.bottom = false;
    edges.left = false;
    edges.right = false;
    edges.top = true;
  }
  const style = border.preset === 'thickBox' ? 'thick' : (border.style ?? 'thin');
  const edgeXml = (name: string, on?: boolean) =>
    on
      ? `<${name} style="${border.preset === 'doubleBottom' && name === 'bottom' ? 'double' : style}"><color rgb="${argb(border.color ?? '#000000')}"/></${name}>`
      : `<${name}/>`;
  const diagonal =
    edges.diagonalDown || edges.diagonalUp
      ? `<diagonal style="${style}"><color rgb="${argb(border.color ?? '#000000')}"/></diagonal>`
      : '<diagonal/>';
  return `<border${edges.diagonalDown ? ' diagonalDown="1"' : ''}${edges.diagonalUp ? ' diagonalUp="1"' : ''}>${edgeXml('left', edges.left)}${edgeXml('right', edges.right)}${edgeXml('top', edges.top)}${edgeXml('bottom', edges.bottom)}${diagonal}</border>`;
}

function alignmentXml(format: SheetFormatPatch): string | null {
  const attrs: string[] = [];
  if (format.horizontal) {
    attrs.push(
      `horizontal="${format.horizontal === 'centerContinuous' ? 'centerContinuous' : format.horizontal}"`,
    );
  }
  if (format.vertical) {
    attrs.push(`vertical="${format.vertical === 'middle' ? 'center' : format.vertical}"`);
  }
  if (format.wrap) attrs.push('wrapText="1"');
  if (format.shrinkToFit) attrs.push('shrinkToFit="1"');
  if (format.indent) attrs.push(`indent="${format.indent}"`);
  if (format.orientation === 'vertical') attrs.push('textRotation="255"');
  else if (typeof format.orientation === 'number' && format.orientation !== 0) {
    attrs.push(
      `textRotation="${format.orientation < 0 ? 90 - format.orientation : format.orientation}"`,
    );
  }
  if (format.textDirection === 'rtl') attrs.push('readingOrder="2"');
  if (format.textDirection === 'ltr') attrs.push('readingOrder="1"');
  return attrs.length ? `<alignment ${attrs.join(' ')}/>` : null;
}
/** Worksheet part paths in workbook order, via workbook.xml + rels. */
function sheetPartPaths(workbookXml: string, relsXml: string): string[] {
  return worksheetPaths(workbookXml, relsXml);

/**
 * Worksheet file paths in workbook sheet order, via workbook.xml + rels.
 * (`sheetPartPaths` is the same lookup under its slice-15 name.)
 */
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
  return paths;
}

function sheetPartPaths(workbookXml: string, relsXml: string): string[] {
  return worksheetPaths(workbookXml, relsXml);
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
  }
interface StyleSections {
  fonts: string[];
  fills: string[];
  borders: string[];
  numFmts: string[];
  nextNumFmtId: () => number;
function numFmtIdFor(format: SheetFormatPatch, sections: StyleSections): number {
  if (!format.numberFormat) return 0;
  const pattern =
    format.numberFormat === 'currency'
      ? '"$"#,##0.00'
      : format.numberFormat === 'percent0'
        ? '0%'
        : format.numberFormat === 'comma'
          ? '#,##0.00'
          : format.numberFormat;
  const builtin = BUILTIN_NUM_FMT[pattern] ?? 0;
  if (builtin || pattern === 'General') return builtin;
  const existing = sections.numFmts.find((e) => attr(e, 'formatCode') === pattern);
  if (existing) return Number(attr(existing, 'numFmtId'));
  const numFmtId = sections.nextNumFmtId();
  sections.numFmts.push(`<numFmt numFmtId="${numFmtId}" formatCode="${escapeXml(pattern)}"/>`);
  return numFmtId;
function definitionXf(definition: SheetCellStyle, sections: StyleSections): string {
  const format =
    definition.format && Object.keys(definition.format).length
      ? definition.format
      : ((definition.patch ?? {}) as SheetFormatPatch);
  const font = fontXml(format);
  const fill = fillXml(format);
  const border = borderXml(format);
  const alignment = alignmentXml(format);
  const numFmtId = numFmtIdFor(format, sections);
  const protection = definition.protection
    ? `<protection locked="${definition.protection.locked === false ? 0 : 1}"${definition.protection.hidden ? ' hidden="1"' : ''}/>`
    : null;
  const children = [alignment, protection].filter(Boolean).join('');
  return (
    `<xf numFmtId="${numFmtId}" fontId="${font ? appendUnique(sections.fonts, font) : 0}" ` +
    `fillId="${fill ? appendUnique(sections.fills, fill) : 0}" borderId="${border ? appendUnique(sections.borders, border) : 0}"` +
    `${numFmtId ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}` +
    `${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}` +
    `${alignment ? ' applyAlignment="1"' : ''}${protection ? ' applyProtection="1"' : ''}` +
    (children ? `>${children}</xf>` : '/>')
  );
/** Clone each assigned cell's xf with xfId pointing at its style. */
function linkSheetAssignments(
  sheetXml: string,
  assignments: Record<string, string>,
  styleXfIndex: Map<string, number>,
  cellXfs: string[],
): string {
  let next = sheetXml;
  for (const [key, styleName] of Object.entries(assignments)) {
    const xfIndex = styleXfIndex.get(styleName);
    if (xfIndex === undefined) continue;
    const [row, column] = key.split(',').map(Number) as [number, number];
    const ref = `${columnLetters(column)}${row + 1}`;
    const cellPattern = new RegExp(`<c\\b([^>]*\\br="${ref}"[^>]*?)(/?)>`);
    const cellMatch = cellPattern.exec(next);
    const currentS = cellMatch ? Number(attr(cellMatch[1] as string, 's') ?? 0) : 0;
    const baseXf =
      cellXfs[currentS] ?? '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>';
    const linkedXf = /\bxfId="\d+"/.test(baseXf)
      ? baseXf.replace(/\bxfId="\d+"/, `xfId="${xfIndex}"`)
      : baseXf.replace(/^<xf\b/, `<xf xfId="${xfIndex}"`);
    const linkedIndex = appendUnique(cellXfs, linkedXf);
    if (cellMatch) {
      const attrs = /\bs="\d+"/.test(cellMatch[1] as string)
        ? (cellMatch[1] as string).replace(/\bs="\d+"/, `s="${linkedIndex}"`)
        : `${cellMatch[1]} s="${linkedIndex}"`;
      next = next.replace(cellPattern, `<c${attrs}${cellMatch[2]}>`);
    } else {
      const rowPattern = new RegExp(`(<row\\b[^>]*\\br="${row + 1}"[^>]*>)`);
      if (rowPattern.test(next)) {
        next = next.replace(rowPattern, `$1<c r="${ref}" s="${linkedIndex}"/>`);
      } else if (next.includes('</sheetData>')) {
        next = next.replace(
          '</sheetData>',
          `<row r="${row + 1}"><c r="${ref}" s="${linkedIndex}"/></row></sheetData>`,
        );
      }
    }
  return next;
export async function addCellStylesToXlsx(
  buffer: Buffer,
  workbook: SheetWorkbook,
): Promise<Buffer> {
  const assignedNames = new Set(
    Object.values(workbook.cellStyleAssignments).flatMap((a) => Object.values(a)),
  );
  const definitions = listCellStyles(workbook).filter(
    (style) =>
      workbook.cellStyles.some((s) => s.name.toLowerCase() === style.name.toLowerCase()) ||
      assignedNames.has(style.name),
  );
  if (!definitions.length) return buffer;
  if (!definitions.length && !workbook.deletedBuiltInCellStyles.length) return buffer;
  const zip = await JSZip.loadAsync(buffer);
  const stylesFile = zip.file('xl/styles.xml');
  if (!stylesFile) return buffer;
  let stylesXml = await stylesFile.async('string');

  const fonts = sectionEntries(stylesXml, 'fonts', 'font');
  const fills = sectionEntries(stylesXml, 'fills', 'fill');
  const borders = sectionEntries(stylesXml, 'borders', 'border');
  const numFmts = sectionEntries(stylesXml, 'numFmts', 'numFmt');
  const cellStyleXfs = sectionEntries(stylesXml, 'cellStyleXfs', 'xf');
  const cellXfs = sectionEntries(stylesXml, 'cellXfs', 'xf');
  const tombstoned = new Set(workbook.deletedBuiltInCellStyles.map((n) => n.toLowerCase()));
  let cellStyles = sectionEntries(stylesXml, 'cellStyles', 'cellStyle').filter(
    (entry) => !tombstoned.has((attr(entry, 'name') ?? '').toLowerCase()),
  );
  let nextNumFmtId = Math.max(163, ...numFmts.map((e) => Number(attr(e, 'numFmtId') ?? 0))) + 1;

  const styleXfIndex = new Map<string, number>();
  for (const definition of definitions) {
    const format = definition.format ?? definition.patch ?? {};
    const font = fontXml(format);
    const fill = fillXml(format);
    const border = borderXml(format);
    const alignment = alignmentXml(format);
    let numFmtId = 0;
    if (format.numberFormat) {
      const pattern =
        format.numberFormat === 'currency'
          ? '"$"#,##0.00'
          : format.numberFormat === 'percent0'
            ? '0%'
            : format.numberFormat === 'comma'
              ? '#,##0.00'
              : format.numberFormat;
      numFmtId = BUILTIN_NUM_FMT[pattern] ?? 0;
      if (!numFmtId && pattern !== 'General') {
        const existing = numFmts.find((e) => attr(e, 'formatCode') === pattern);
        if (existing) numFmtId = Number(attr(existing, 'numFmtId'));
        else {
          numFmtId = nextNumFmtId++;
          numFmts.push(`<numFmt numFmtId="${numFmtId}" formatCode="${escapeXml(pattern)}"/>`);
        }
      }
    }
    const protection = definition.protection
      ? `<protection locked="${definition.protection.locked === false ? 0 : 1}"${definition.protection.hidden ? ' hidden="1"' : ''}/>`
      : null;
    const children = [alignment, protection].filter(Boolean).join('');
    const xf =
      `<xf numFmtId="${numFmtId}" fontId="${font ? appendUnique(fonts, font) : 0}" ` +
      `fillId="${fill ? appendUnique(fills, fill) : 0}" borderId="${border ? appendUnique(borders, border) : 0}"` +
      `${numFmtId ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}` +
      `${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}` +
      `${alignment ? ' applyAlignment="1"' : ''}${protection ? ' applyProtection="1"' : ''}` +
      (children ? `>${children}</xf>` : '/>');
    const xfIndex = appendUnique(cellStyleXfs, xf);
    const xfIndex = appendUnique(
      cellStyleXfs,
      definitionXf(definition, {
        fonts,
        fills,
        borders,
        numFmts,
        nextNumFmtId: () => nextNumFmtId++,
      }),
    );
    styleXfIndex.set(definition.name, xfIndex);
    cellStyles = cellStyles.filter(
      (entry) => (attr(entry, 'name') ?? '').toLowerCase() !== definition.name.toLowerCase(),
    );
    cellStyles.push(
      `<cellStyle name="${escapeXml(definition.name)}" xfId="${xfIndex}"${definition.name === 'Normal' ? ' builtinId="0"' : ''}/>`,
    );
  }

  // Assignment linkage: clone each assigned cell's xf with xfId set.
  const workbookXml = (await zip.file('xl/workbook.xml')?.async('string')) ?? '';
  const relsXml = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) ?? '';
  const partPaths = worksheetPaths(workbookXml, relsXml);
  for (const [index, sheetId] of workbook.sheetOrder.entries()) {
    const assignments = workbook.cellStyleAssignments[sheetId];
    const partPath = partPaths[index];
    if (!assignments || !Object.keys(assignments).length || !partPath) continue;
    const part = zip.file(partPath);
    if (!part) continue;
    const sheetXml = linkSheetAssignments(
      await part.async('string'),
      assignments,
      styleXfIndex,
      cellXfs,
    );
    zip.file(partPath, sheetXml);
  }

  if (numFmts.length) stylesXml = replaceSection(stylesXml, 'numFmts', numFmts);
  stylesXml = replaceSection(stylesXml, 'fonts', fonts);
  stylesXml = replaceSection(stylesXml, 'fills', fills);
  stylesXml = replaceSection(stylesXml, 'borders', borders);
  stylesXml = replaceSection(stylesXml, 'cellStyleXfs', cellStyleXfs);
  stylesXml = replaceSection(stylesXml, 'cellXfs', cellXfs);
  stylesXml = replaceSection(stylesXml, 'cellStyles', cellStyles);
  zip.file('xl/styles.xml', stylesXml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function formatFromXf(
  xf: string,
  fonts: string[],
  fills: string[],
  borders: string[],
  numFmtPatterns: Map<number, string>,
): { format: SheetFormatPatch; protection?: SheetCellStyle['protection'] } {
  const format: SheetFormatPatch = {};
function fontFormatFromXf(xf: string, fonts: string[], format: SheetFormatPatch): void {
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

}
function fillBorderFormatFromXf(
  xf: string,
  fills: string[],
  borders: string[],
  format: SheetFormatPatch,
): void {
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

}
function alignmentFormatFromXf(xf: string, format: SheetFormatPatch): void {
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

}
function formatFromXf(
  xf: string,
  fonts: string[],
  fills: string[],
  borders: string[],
  numFmtPatterns: Map<number, string>,
): { format: SheetFormatPatch; protection?: SheetCellStyle['protection'] } {
  const format: SheetFormatPatch = {};
  fontFormatFromXf(xf, fonts, format);
  fillBorderFormatFromXf(xf, fills, borders, format);
  const numFmtId = Number(attr(xf, 'numFmtId') ?? 0);
  const pattern = numFmtPatterns.get(numFmtId) ?? BUILTIN_NUM_FMT_PATTERN[numFmtId];
  if (pattern && pattern !== 'General') format.numberFormat = pattern;
  alignmentFormatFromXf(xf, format);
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
  deletedBuiltInCellStyles: string[];
}> {
  const empty = { cellStyles: [], assignmentsBySheetIndex: {}, deletedBuiltInCellStyles: [] };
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
interface ReadSections {
  fonts: string[];
  fills: string[];
  borders: string[];
  cellStyleXfs: string[];
  numFmtPatterns: Map<number, string>;
}

function readStyleDefinitions(
  stylesXml: string,
  sections: ReadSections,
): { cellStyles: SheetCellStyle[]; nameByStyleXf: Map<number, string> } {
  const catalogue = new Map(builtinCellStyles().map((s) => [s.name.toLowerCase(), s]));
  const cellStyles: SheetCellStyle[] = [];
  const nameByStyleXf = new Map<number, string>();
  for (const entry of sectionEntries(stylesXml, 'cellStyles', 'cellStyle')) {
    const name = attr(entry, 'name');
    const xfId = Number(attr(entry, 'xfId') ?? -1);
    if (!name || !sections.cellStyleXfs[xfId]) continue;
    nameByStyleXf.set(xfId, name);
    const { format, protection } = formatFromXf(
      sections.cellStyleXfs[xfId] as string,
      sections.fonts,
      sections.fills,
      sections.borders,
      sections.numFmtPatterns,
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
      patch: structuredClone(format) as Record<string, unknown>,
      protection,
    });
  }

      patch: structuredClone(format),
  return { cellStyles, nameByStyleXf };
}
async function readStyleAssignments(
  zip: JSZip,
  cellXfs: string[],
  nameByStyleXf: Map<number, string>,
): Promise<Record<number, Record<string, string>>> {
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
  // A file carrying only Normal (e.g. ExcelJS output) has no gallery;
  // absent built-ins are deletions only when a real gallery is present.
  const present = new Set(cellStyles.map((style) => style.name.toLowerCase()));
  const hasGallery = builtinCellStyles().some(
    (style) => style.name !== 'Normal' && present.has(style.name.toLowerCase()),
  );
  const deletedBuiltInCellStyles = hasGallery
    ? builtinCellStyles()
        .filter((style) => !present.has(style.name.toLowerCase()))
        .map((style) => style.name)
    : [];
  return { cellStyles, assignmentsBySheetIndex, deletedBuiltInCellStyles };
  return assignmentsBySheetIndex;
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
  const { cellStyles, nameByStyleXf } = readStyleDefinitions(stylesXml, {
    fonts,
    fills,
    borders,
    cellStyleXfs,
    numFmtPatterns,
  });
  const assignmentsBySheetIndex = await readStyleAssignments(zip, cellXfs, nameByStyleXf);
}
