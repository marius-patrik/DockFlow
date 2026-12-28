import type ExcelJS from 'exceljs';
import { argbToHex } from './argb-to-hex';

const BORDER_STYLE_CODE: Record<string, number> = {
  thin: 1,
  hair: 2,
  dotted: 3,
  dashed: 4,
  dashDot: 5,
  dashDotDot: 6,
  double: 7,
  medium: 8,
  mediumDashed: 9,
  mediumDashDot: 10,
  mediumDashDotDot: 11,
  slantDashDot: 12,
  thick: 13,
};

export function excelCellStyle(cell: ExcelJS.Cell): Record<string, unknown> | undefined {
  const style: Record<string, unknown> = {};
  if (cell.font?.name) style.ff = cell.font.name;
  if (cell.font?.size) style.fs = cell.font.size;
  if (cell.font?.bold) style.bl = 1;
  if (cell.font?.italic) style.it = 1;
  if (cell.font?.underline) {
    const code = (
      { double: 10, singleAccounting: 18, doubleAccounting: 19 } as Record<string, number>
    )[String(cell.font.underline)];
    style.ul = code ? { s: 1, t: code } : { s: 1, t: 12 };
  }
  if (cell.font?.strike) style.st = { s: 1 };
  if (cell.font?.vertAlign === 'superscript') style.va = 3;
  if (cell.font?.vertAlign === 'subscript') style.va = 2;
  const fontColor = argbToHex(cell.font?.color);
  if (fontColor) style.cl = { rgb: fontColor };
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const bg = argbToHex(fill.fgColor);
    if (bg) style.bg = { rgb: bg };
  }
  const border = cell.border;
  if (border) {
    const bd: Record<string, unknown> = {};
    const edge = (value: Partial<ExcelJS.Border> | undefined) => {
      if (!value?.style) return undefined;
      const rgb = argbToHex(value.color);
      return { s: BORDER_STYLE_CODE[value.style] ?? 1, cl: rgb ? { rgb } : { rgb: '#000000' } };
    };
    for (const [name, key] of [
      ['top', 't'],
      ['right', 'r'],
      ['bottom', 'b'],
      ['left', 'l'],
    ] as const) {
      const value = edge(border[name]);
      if (value) bd[key] = value;
    }
    const diagonal = border.diagonal as
      | (ExcelJS.Border & { up?: boolean; down?: boolean })
      | undefined;
    const diagonalEdge = edge(diagonal);
    if (diagonalEdge && diagonal?.down) bd.tl_br = diagonalEdge;
    if (diagonalEdge && diagonal?.up) bd.bl_tr = diagonalEdge;
    if (Object.keys(bd).length) style.bd = bd;
  }
  const alignment = cell.alignment;
  if (alignment) {
    const ht: Record<string, number> = { left: 1, center: 2, right: 3, justify: 4, distributed: 6 };
    const vt: Record<string, number> = { top: 1, middle: 2, bottom: 3 };
    if (alignment.horizontal === 'fill' || alignment.horizontal === 'centerContinuous') {
      style.dockflowHorizontal = alignment.horizontal;
    } else if (alignment.horizontal && ht[alignment.horizontal]) {
      style.ht = ht[alignment.horizontal];
    }
    if (alignment.vertical === 'justify' || alignment.vertical === 'distributed') {
      style.dockflowVertical = alignment.vertical;
    } else if (alignment.vertical && vt[alignment.vertical]) {
      style.vt = vt[alignment.vertical];
    }
    if (alignment.wrapText) style.tb = 3;
    if (alignment.shrinkToFit) style.stf = 1;
    if (alignment.indent) style.dockflowIndent = alignment.indent;
    if (alignment.textRotation === 'vertical') style.tr = { a: 0, v: 1 };
    else if (typeof alignment.textRotation === 'number' && alignment.textRotation !== 0) {
      style.tr = { a: alignment.textRotation, v: 0 };
    }
    if (alignment.readingOrder === 'rtl') style.td = 2;
    if (alignment.readingOrder === 'ltr') style.td = 1;
  }
  if (cell.numFmt && cell.numFmt !== 'General') style.n = { pattern: cell.numFmt };
  return Object.keys(style).length ? style : undefined;
}
