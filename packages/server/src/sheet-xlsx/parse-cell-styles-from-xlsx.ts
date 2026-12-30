import { SHEET_BUILT_IN_CELL_STYLES } from '@dockflow/plugin-sheet/functions/sheet-cell-style-catalogue';
import {
  columnIndex,
  type SheetCellStyle,
  type SheetCellStyleFormat,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import JSZip from 'jszip';
import { attr } from './attr';
import { BUILT_IN_NUM_FORMATS } from './cell-styles-xml';
import { sectionInner } from './section-inner';
import { splitChildren } from './split-children';
import { worksheetPaths } from './worksheet-paths';

export interface ParsedCellStyles {
  cellStyles: SheetCellStyle[];
  /** Assignments keyed by sheet index in workbook order, then "row,col". */
  assignmentsBySheetIndex: Record<number, Record<string, string>>;
  deletedBuiltInCellStyles: string[];
}

function hexFromArgb(rgb: string | undefined): string | undefined {
  if (!rgb || rgb.length < 6) return undefined;
  return `#${rgb.slice(-6).toLowerCase()}`;
}

function formatFromFont(font: string | undefined, apply: boolean): SheetCellStyleFormat {
  const format: SheetCellStyleFormat = {};
  if (!font) return format;
  if (/<b(?:\s[^>]*)?\/>|<b>/.test(font) && !/<b val="(?:0|false)"/.test(font)) format.bold = true;
  if (/<i(?:\s[^>]*)?\/>|<i>/.test(font) && !/<i val="(?:0|false)"/.test(font)) {
    format.italic = true;
  }
  if (/<strike/.test(font)) format.strikethrough = true;
  const underline = /<u(?:\s+val="([^"]*)")?\s*\/>/.exec(font);
  if (underline) {
    const value = underline[1];
    format.underline =
      value === 'double' || value === 'singleAccounting' || value === 'doubleAccounting'
        ? value
        : 'single';
  }
  const vertAlign = /<vertAlign val="(superscript|subscript)"/.exec(font);
  if (vertAlign) format.baseline = vertAlign[1] as 'superscript' | 'subscript';
  const color = hexFromArgb(/<color[^>]*\brgb="([^"]*)"/.exec(font)?.[1]);
  if (color && color !== '#000000') format.fontColor = color;
  if (apply) {
    const name = /<name val="([^"]*)"/.exec(font)?.[1];
    if (name && name !== 'Calibri') format.fontFamily = name;
    const size = /<sz val="([\d.]+)"/.exec(font)?.[1];
    if (size && Number(size) !== 11) format.fontSize = Number(size);
    if (color === '#000000') format.fontColor = color;
  }
  return format;
}

function formatFromFill(fill: string | undefined): SheetCellStyleFormat {
  if (!fill?.includes('patternType="solid"')) return {};
  const fg = hexFromArgb(/<fgColor[^>]*\brgb="([^"]*)"/.exec(fill)?.[1]);
  return fg ? { fillColor: fg } : {};
}

function formatFromBorder(border: string | undefined): SheetCellStyleFormat {
  if (!border) return {};
  const edges: NonNullable<SheetCellStyleFormat['border']>['edges'] = {};
  let lineStyle: string | undefined;
  let color: string | undefined;
  for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
    const match = new RegExp(`<${edge} style="([^"]*)">([\\s\\S]*?)</${edge}>`).exec(border);
    if (!match) continue;
    edges[edge] = true;
    lineStyle ??= match[1];
    color ??= hexFromArgb(/<color[^>]*\brgb="([^"]*)"/.exec(match[2] as string)?.[1]);
  }
  const diagonal = /<diagonal style="([^"]*)">([\s\S]*?)<\/diagonal>/.exec(border);
  if (diagonal) {
    if (/diagonalDown="(?:1|true)"/.test(border)) edges.diagonalDown = true;
    if (/diagonalUp="(?:1|true)"/.test(border)) edges.diagonalUp = true;
    lineStyle ??= diagonal[1];
    color ??= hexFromArgb(/<color[^>]*\brgb="([^"]*)"/.exec(diagonal[2] as string)?.[1]);
  }
  if (!Object.keys(edges).length) return {};
  const known = [
    'thin',
    'hair',
    'dotted',
    'dashed',
    'dashDot',
    'dashDotDot',
    'double',
    'medium',
    'mediumDashed',
    'mediumDashDot',
    'mediumDashDotDot',
    'slantDashDot',
    'thick',
  ] as const;
  return {
    border: {
      edges,
      style: known.includes(lineStyle as (typeof known)[number])
        ? (lineStyle as (typeof known)[number])
        : 'thin',
      ...(color ? { color } : {}),
    },
  };
}

function formatFromAlignment(xf: string): SheetCellStyleFormat {
  const format: SheetCellStyleFormat = {};
  const alignment = /<alignment\b[^>]*>/.exec(xf)?.[0];
  if (!alignment) return format;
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
    vertical === 'middle' ||
    vertical === 'bottom' ||
    vertical === 'justify' ||
    vertical === 'distributed'
  ) {
    format.vertical = vertical;
  } else if (vertical === 'center') {
    format.vertical = 'middle';
  }
  if (attr(alignment, 'wrapText') === '1' || attr(alignment, 'wrapText') === 'true') {
    format.wrap = true;
  }
  if (attr(alignment, 'shrinkToFit') === '1') format.shrinkToFit = true;
  const indent = attr(alignment, 'indent');
  if (indent && Number(indent) > 0) format.indent = Number(indent);
  const rotation = attr(alignment, 'textRotation');
  if (rotation === '255') format.orientation = 'vertical';
  else if (rotation && Number(rotation) !== 0) {
    const value = Number(rotation);
    format.orientation = value > 90 ? 90 - value : value;
  }
  const readingOrder = attr(alignment, 'readingOrder');
  if (readingOrder === '2') format.textDirection = 'rtl';
  if (readingOrder === '1') format.textDirection = 'ltr';
  return format;
}

/**
 * Read named cell-style definitions and cell linkage from an xlsx
 * buffer's styles.xml. Returns null when the file has no cellStyles
 * section (definitions then stay at the built-in catalogue).
 */
export async function parseCellStylesFromXlsx(bytes: Buffer): Promise<ParsedCellStyles | null> {
  const zip = await JSZip.loadAsync(bytes);
  const stylesFile = zip.file('xl/styles.xml');
  if (!stylesFile) return null;
  const stylesXml = await stylesFile.async('string');
  const cellStylesInner = sectionInner(stylesXml, 'cellStyles');
  if (cellStylesInner === null) return null;
  const styleEntries = splitChildren(cellStylesInner, 'cellStyle');
  if (!styleEntries.length) return null;

  const fonts = splitChildren(sectionInner(stylesXml, 'fonts') ?? '', 'font');
  const fills = splitChildren(sectionInner(stylesXml, 'fills') ?? '', 'fill');
  const borders = splitChildren(sectionInner(stylesXml, 'borders') ?? '', 'border');
  const styleXfs = splitChildren(sectionInner(stylesXml, 'cellStyleXfs') ?? '', 'xf');
  const cellXfs = splitChildren(sectionInner(stylesXml, 'cellXfs') ?? '', 'xf');
  const customNumFormats = new Map<number, string>();
  for (const entry of splitChildren(sectionInner(stylesXml, 'numFmts') ?? '', 'numFmt')) {
    const id = attr(entry, 'numFmtId');
    const code = attr(entry, 'formatCode');
    if (id && code) customNumFormats.set(Number(id), code);
  }

  const cellStyles: SheetCellStyle[] = [];
  const nameByStyleIndex: string[] = [];
  for (const entry of styleEntries) {
    const name = attr(entry, 'name');
    if (!name) continue;
    nameByStyleIndex.push(name);
    const xf = styleXfs[Number(attr(entry, 'xfId') ?? 0)] ?? '';
    const numFmtId = Number(attr(xf, 'numFmtId') ?? 0);
    const numberFormat = customNumFormats.get(numFmtId) ?? BUILT_IN_NUM_FORMATS[numFmtId];
    const format: SheetCellStyleFormat = {
      ...formatFromFont(fonts[Number(attr(xf, 'fontId') ?? 0)], attr(xf, 'applyFont') === '1'),
      ...formatFromFill(fills[Number(attr(xf, 'fillId') ?? 0)]),
      ...formatFromBorder(borders[Number(attr(xf, 'borderId') ?? 0)]),
      ...formatFromAlignment(xf),
      ...(numberFormat && numFmtId !== 0 ? { numberFormat } : {}),
    };
    const builtIn = SHEET_BUILT_IN_CELL_STYLES.find(
      (style) => style.name.toLowerCase() === name.toLowerCase(),
    );
    const protectionMatch = /<protection\b[^>]*>/.exec(xf)?.[0];
    const style: SheetCellStyle = {
      name,
      ...(builtIn ? { builtIn: true, category: builtIn.category } : { category: 'custom' }),
      format,
      patch: structuredClone(format),
    };
    if (protectionMatch) {
      style.protection = {
        locked: attr(protectionMatch, 'locked') !== '0',
        ...(attr(protectionMatch, 'hidden') === '1' ? { hidden: true } : {}),
      };
    }
    cellStyles.push(style);
  }

  const workbookXml = (await zip.file('xl/workbook.xml')?.async('string')) ?? '';
  const relsXml = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) ?? '';
  const paths = worksheetPaths(workbookXml, relsXml);
  const assignmentsBySheetIndex: Record<number, Record<string, string>> = {};
  for (const [sheetIndex, path] of paths.entries()) {
    const sheetFile = zip.file(path);
    if (!sheetFile) continue;
    const sheetXml = await sheetFile.async('string');
    const assignments: Record<string, string> = {};
    for (const match of sheetXml.matchAll(/<c\b[^>]*>/g)) {
      const ref = attr(match[0], 'r');
      const s = attr(match[0], 's');
      if (!ref || s === undefined) continue;
      const xf = cellXfs[Number(s)];
      if (!xf) continue;
      const styleName = nameByStyleIndex[Number(attr(xf, 'xfId') ?? 0)];
      if (!styleName || styleName.toLowerCase() === 'normal') continue;
      const cellRef = /^([A-Z]+)(\d+)$/.exec(ref);
      if (!cellRef) continue;
      assignments[`${Number(cellRef[2]) - 1},${columnIndex(cellRef[1] as string)}`] = styleName;
    }
    if (Object.keys(assignments).length) assignmentsBySheetIndex[sheetIndex] = assignments;
  }

  const present = new Set(cellStyles.map((style) => style.name.toLowerCase()));
  // A file carrying only Normal (e.g. ExcelJS output) has no gallery;
  // absent built-ins are deletions only when a real gallery is present.
  const hasGallery = SHEET_BUILT_IN_CELL_STYLES.some(
    (style) => style.name !== 'Normal' && present.has(style.name.toLowerCase()),
  );
  const deletedBuiltInCellStyles = hasGallery
    ? SHEET_BUILT_IN_CELL_STYLES.filter((style) => !present.has(style.name.toLowerCase())).map(
        (style) => style.name,
      )
    : [];
  return { cellStyles, assignmentsBySheetIndex, deletedBuiltInCellStyles };
}
