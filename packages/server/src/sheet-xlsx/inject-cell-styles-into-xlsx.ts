import { cellStyleCatalogue } from '@dockflow/client/lib/sheet-cell-styles-cell-style-catalogue';
import {
  columnLetters,
  type SheetCellStyle,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import JSZip from 'jszip';
import { attr } from './attr';
import { escapeXml } from './escape-xml';
import { sectionInner } from './section-inner';
import { setAttr } from './set-attr';
import { splitChildren } from './split-children';
import { worksheetPaths } from './worksheet-paths';

function argb(hex: string): string {
  return `FF${hex.replace('#', '').toUpperCase()}`;
}

function fontXml(style: SheetCellStyle): string {
  const format = style.format ?? style.patch ?? {};
  // OOXML font child sequence: name, b, i, strike, color, sz, u, vertAlign.
  const parts: string[] = [`<name val="${escapeXml(format.fontFamily ?? 'Calibri')}"/>`];
  if (format.bold) parts.push('<b/>');
  if (format.italic) parts.push('<i/>');
  if (format.strikethrough) parts.push('<strike/>');
  if (format.fontColor) parts.push(`<color rgb="${argb(format.fontColor)}"/>`);
  parts.push(`<sz val="${format.fontSize ?? 11}"/>`);
  if (format.underline && format.underline !== 'none') {
    parts.push(format.underline === 'single' ? '<u/>' : `<u val="${format.underline}"/>`);
  }
  if (format.baseline === 'superscript' || format.baseline === 'subscript') {
    parts.push(`<vertAlign val="${format.baseline}"/>`);
  }
  return `<font>${parts.join('')}</font>`;
}

function fillXml(style: SheetCellStyle): string {
  if (!(style.format ?? style.patch)?.fillColor)
    return '<fill><patternFill patternType="none"/></fill>';
  return `<fill><patternFill patternType="solid"><fgColor rgb="${argb((style.format ?? style.patch)?.fillColor as string)}"/><bgColor rgb="${argb((style.format ?? style.patch)?.fillColor as string)}"/></patternFill></fill>`;
}

function borderXml(style: SheetCellStyle): string {
  const border = (style.format ?? style.patch)?.border;
  const edges = new Set<string>();
  if (border?.preset && border.preset !== 'none') {
    const presetEdges: Record<string, string[]> = {
      bottom: ['bottom'],
      top: ['top'],
      left: ['left'],
      right: ['right'],
      all: ['left', 'right', 'top', 'bottom'],
      outside: ['left', 'right', 'top', 'bottom'],
      thickBox: ['left', 'right', 'top', 'bottom'],
      doubleBottom: ['bottom'],
      inside: ['left', 'right', 'top', 'bottom'],
      insideHorizontal: ['top', 'bottom'],
      insideVertical: ['left', 'right'],
    };
    for (const edge of presetEdges[border.preset] ?? []) edges.add(edge);
  }
  for (const [edge, on] of Object.entries(border?.edges ?? {})) {
    if (on) edges.add(edge);
  }
  const lineStyle =
    border?.preset === 'doubleBottom'
      ? 'double'
      : border?.preset === 'thickBox'
        ? 'thick'
        : (border?.style ?? 'thin');
  const color = border?.color ? `<color rgb="${argb(border.color)}"/>` : '';
  const edgeXml = (edge: string) =>
    edges.has(edge) ? `<${edge} style="${lineStyle}">${color}</${edge}>` : `<${edge}/>`;
  const diagonal =
    edges.has('diagonalDown') || edges.has('diagonalUp')
      ? `<diagonal style="${lineStyle}">${color}</diagonal>`
      : '<diagonal/>';
  const diagonalAttrs = `${edges.has('diagonalDown') ? ' diagonalDown="1"' : ''}${edges.has('diagonalUp') ? ' diagonalUp="1"' : ''}`;
  return `<border${diagonalAttrs}>${edgeXml('left')}${edgeXml('right')}${edgeXml('top')}${edgeXml('bottom')}${diagonal}</border>`;
}

function alignmentXml(style: SheetCellStyle): string {
  const format = style.format ?? style.patch ?? {};
  const attrs: string[] = [];
  if (format.horizontal) attrs.push(`horizontal="${format.horizontal}"`);
  if (format.vertical) attrs.push(`vertical="${format.vertical}"`);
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
  return attrs.length ? `<alignment ${attrs.join(' ')}/>` : '';
}

/**
 * Write named cell-style definitions and cell linkage into an xlsx
 * buffer's styles.xml. Workbooks with no style activity pass through
 * unchanged. Direct cell formatting is untouched; assigned cells get
 * a cloned cellXfs entry whose xfId points at their named style.
 */
export async function injectCellStylesIntoXlsx(
  bytes: Buffer,
  workbook: SheetWorkbook,
): Promise<Buffer> {
  const hasActivity =
    workbook.cellStyles.length > 0 ||
    Object.keys(workbook.cellStyleAssignments).length > 0 ||
    workbook.deletedBuiltInCellStyles.length > 0;
  if (!hasActivity) return bytes;
  const zip = await JSZip.loadAsync(bytes);
  const stylesFile = zip.file('xl/styles.xml');
  if (!stylesFile) return bytes;
  const stylesXml = await stylesFile.async('string');

  const fonts = splitChildren(sectionInner(stylesXml, 'fonts') ?? '', 'font');
  const fills = splitChildren(sectionInner(stylesXml, 'fills') ?? '', 'fill');
  const borders = splitChildren(sectionInner(stylesXml, 'borders') ?? '', 'border');
  const cellXfs = splitChildren(sectionInner(stylesXml, 'cellXfs') ?? '', 'xf');
  if (!fonts.length) fonts.push(fontXml({ name: 'Normal', format: {} }));
  if (!fills.length) fills.push('<fill><patternFill patternType="none"/></fill>');
  if (fills.length === 1) fills.push('<fill><patternFill patternType="gray125"/></fill>');
  if (!borders.length) {
    borders.push('<border><left/><right/><top/><bottom/><diagonal/></border>');
  }
  if (!cellXfs.length)
    cellXfs.push('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');

  const numFmtsInner = sectionInner(stylesXml, 'numFmts') ?? '';
  const numFmts = splitChildren(numFmtsInner, 'numFmt');
  let nextNumFmtId =
    Math.max(163, ...numFmts.map((entry) => Number(attr(entry, 'numFmtId') ?? 163))) + 1;
  const numFmtIdFor = (pattern: string): number => {
    const existing = numFmts.find((entry) => attr(entry, 'formatCode') === pattern);
    if (existing) return Number(attr(existing, 'numFmtId'));
    const id = nextNumFmtId++;
    numFmts.push(`<numFmt numFmtId="${id}" formatCode="${escapeXml(pattern)}"/>`);
    return id;
  };
  const indexOf = (list: string[], xml: string): number => {
    const existing = list.indexOf(xml);
    if (existing >= 0) return existing;
    list.push(xml);
    return list.length - 1;
  };

  const { styles } = cellStyleCatalogue(workbook);
  const styleXfs: string[] = [];
  const cellStyles: string[] = [];
  const styleIndexByName = new Map<string, number>();
  for (const style of styles) {
    const format = style.format ?? style.patch ?? {};
    const fontId = indexOf(fonts, fontXml(style));
    const fillId = indexOf(fills, fillXml(style));
    const borderId = indexOf(borders, borderXml(style));
    const numFmtId = format.numberFormat ? numFmtIdFor(format.numberFormat) : 0;
    const alignment = alignmentXml(style);
    const protection = style.protection
      ? `<protection locked="${style.protection.locked === false ? 0 : 1}"${style.protection.hidden ? ' hidden="1"' : ''}/>`
      : '';
    const apply = [
      format.numberFormat ? 'applyNumberFormat="1"' : '',
      'applyFont="1"',
      format.fillColor ? 'applyFill="1"' : '',
      format.border ? 'applyBorder="1"' : '',
      alignment ? 'applyAlignment="1"' : '',
      protection ? 'applyProtection="1"' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const children = `${alignment}${protection}`;
    styleXfs.push(
      children
        ? `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" ${apply}>${children}</xf>`
        : `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" ${apply}/>`,
    );
    styleIndexByName.set(style.name.toLowerCase(), cellStyles.length);
    cellStyles.push(`<cellStyle name="${escapeXml(style.name)}" xfId="${styleXfs.length - 1}"/>`);
  }

  // Link assigned cells: clone their cellXfs entry with the style xfId.
  const workbookXml = (await zip.file('xl/workbook.xml')?.async('string')) ?? '';
  const relsXml = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) ?? '';
  const paths = worksheetPaths(workbookXml, relsXml);
  const clonedXfIndex = new Map<string, number>();
  for (const [sheetIndex, sheetId] of workbook.sheetOrder.entries()) {
    const assignments = workbook.cellStyleAssignments[sheetId];
    const path = paths[sheetIndex];
    if (!assignments || !path) continue;
    const sheetFile = zip.file(path);
    if (!sheetFile) continue;
    const refToStyle = new Map<string, number>();
    for (const [key, styleName] of Object.entries(assignments)) {
      const [row, column] = key.split(',').map(Number) as [number, number];
      const styleIndex = styleIndexByName.get(styleName.toLowerCase());
      if (styleIndex !== undefined) {
        refToStyle.set(`${columnLetters(column)}${row + 1}`, styleIndex);
      }
    }
    if (!refToStyle.size) continue;
    const sheetXml = await sheetFile.async('string');
    const rewritten = sheetXml.replace(/<c\b[^>]*>/g, (tag) => {
      const ref = attr(tag, 'r');
      const styleIndex = ref ? refToStyle.get(ref) : undefined;
      if (styleIndex === undefined) return tag;
      const currentS = Number(attr(tag, 's') ?? 0);
      const baseXf = cellXfs[currentS] ?? (cellXfs[0] as string);
      const cloneKey = `${currentS}:${styleIndex}`;
      let cloneIndex = clonedXfIndex.get(cloneKey);
      if (cloneIndex === undefined) {
        cellXfs.push(setAttr(baseXf, 'xfId', String(styleIndex)));
        cloneIndex = cellXfs.length - 1;
        clonedXfIndex.set(cloneKey, cloneIndex);
      }
      return setAttr(tag, 's', String(cloneIndex));
    });
    zip.file(path, rewritten);
  }

  const dxfs = sectionInner(stylesXml, 'dxfs');
  const tableStyles = /<tableStyles\b[\s\S]*?<\/tableStyles>/.exec(stylesXml)?.[0];
  const extLst = /<extLst>[\s\S]*?<\/extLst>/.exec(stylesXml)?.[0];
  const rebuilt = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>` : '',
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>`,
    `<fills count="${fills.length}">${fills.join('')}</fills>`,
    `<borders count="${borders.length}">${borders.join('')}</borders>`,
    `<cellStyleXfs count="${styleXfs.length}">${styleXfs.join('')}</cellStyleXfs>`,
    `<cellXfs count="${cellXfs.length}">${cellXfs.join('')}</cellXfs>`,
    `<cellStyles count="${cellStyles.length}">${cellStyles.join('')}</cellStyles>`,
    dxfs ? `<dxfs count="${splitChildren(dxfs, 'dxf').length}">${dxfs}</dxfs>` : '',
    tableStyles ?? '',
    extLst ?? '',
    '</styleSheet>',
  ].join('');
  zip.file('xl/styles.xml', rebuilt);
  const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return Buffer.from(out);
}
