import type ExcelJS from 'exceljs';
import { argbToHex } from './argb-to-hex';

export function excelCellStyle(cell: ExcelJS.Cell): Record<string, unknown> | undefined {
  const style: Record<string, unknown> = {};
  const font: Record<string, unknown> = {};
  if (cell.font?.name) font.ff = cell.font.name;
  if (cell.font?.size) font.fs = cell.font.size;
  if (cell.font?.bold) font.bl = 1;
  if (cell.font?.italic) font.it = 1;
  if (cell.font?.underline) font.ul = { s: 1 };
  if (cell.font?.strike) font.st = { s: 1 };
  const fontColor = argbToHex(cell.font?.color);
  if (fontColor) font.cl = { rgb: fontColor };
  if (Object.keys(font).length) Object.assign(style, font);
  const fill = cell.fill;
  if (fill?.type === 'pattern' && fill.pattern === 'solid') {
    const bg = argbToHex(fill.fgColor);
    if (bg) style.bg = { rgb: bg };
  }
  if (cell.alignment?.horizontal || cell.alignment?.vertical || cell.alignment?.wrapText) {
    const ht = { left: 1, center: 2, right: 3 } as Record<string, number>;
    const vt = { top: 1, middle: 2, bottom: 3 } as Record<string, number>;
    style.al = {
      ht: cell.alignment.horizontal ? ht[cell.alignment.horizontal] : undefined,
      vt: cell.alignment.vertical ? vt[cell.alignment.vertical] : undefined,
      tb: cell.alignment.wrapText ? 3 : undefined,
    };
  }
  if (cell.numFmt && cell.numFmt !== 'General') style.n = { pattern: cell.numFmt };
  return Object.keys(style).length ? style : undefined;
}
