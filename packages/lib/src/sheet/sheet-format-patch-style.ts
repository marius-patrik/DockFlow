import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import {
  HORIZONTAL_CODE,
  type SheetFormatPatch,
  UNDERLINE_CODE,
  VERTICAL_CODE,
} from '@dockflow/lib/sheet/sheet-format';
import { adjustDecimals } from '@dockflow/lib/sheet/sheet-format-adjust-decimals';
import { applyBorder } from '@dockflow/lib/sheet/sheet-format-apply-border';
import { normalizeColor } from '@dockflow/lib/sheet/sheet-format-normalize-color';
import { patternFor } from '@dockflow/lib/sheet/sheet-format-pattern-for';

export function patchStyle(
  style: Record<string, unknown>,
  format: SheetFormatPatch,
  row: number,
  column: number,
  range: SheetRange,
): Record<string, unknown> {
  if (format.clearFormats) return {};
  const next = { ...style };
  if (format.fontFamily !== undefined) {
    if (format.fontFamily === null) delete next.ff;
    else next.ff = format.fontFamily;
  }
  if (format.fontSize !== undefined) {
    if (format.fontSize === null) delete next.fs;
    else next.fs = Math.max(1, Math.min(409, format.fontSize));
  }
  if (format.fontSizeDelta) {
    const current = typeof next.fs === 'number' ? next.fs : 11;
    next.fs = Math.max(1, Math.min(409, current + format.fontSizeDelta));
  }
  if (format.bold !== undefined) next.bl = format.bold ? 1 : 0;
  if (format.italic !== undefined) next.it = format.italic ? 1 : 0;
  if (format.underline !== undefined) {
    if (format.underline === 'none') delete next.ul;
    else next.ul = { s: 1, t: UNDERLINE_CODE[format.underline] };
  }
  if (format.strikethrough !== undefined) {
    if (format.strikethrough) next.st = { s: 1 };
    else delete next.st;
  }
  if (format.baseline !== undefined) {
    next.va = { normal: 1, subscript: 2, superscript: 3 }[format.baseline];
  }
  if (format.fontColor !== undefined) {
    if (format.fontColor === null) delete next.cl;
    else next.cl = { rgb: normalizeColor(format.fontColor) };
  }
  if (format.fillColor !== undefined) {
    if (format.fillColor === null) delete next.bg;
    else next.bg = { rgb: normalizeColor(format.fillColor) };
  }
  if (format.border) applyBorder(next, format.border, row, column, range);
  if (format.horizontal !== undefined) {
    delete next.ht;
    delete next.dockflowHorizontal;
    if (format.horizontal === 'fill' || format.horizontal === 'centerContinuous') {
      next.dockflowHorizontal = format.horizontal;
    } else if (format.horizontal) {
      next.ht = HORIZONTAL_CODE[format.horizontal];
    }
  }
  if (format.vertical !== undefined) {
    delete next.vt;
    delete next.dockflowVertical;
    if (format.vertical === 'justify' || format.vertical === 'distributed') {
      next.dockflowVertical = format.vertical;
    } else if (format.vertical) {
      next.vt = VERTICAL_CODE[format.vertical];
    }
  }
  if (format.wrap !== undefined) next.tb = format.wrap ? 3 : 1;
  if (format.shrinkToFit !== undefined) next.stf = format.shrinkToFit ? 1 : 0;
  if (format.indent !== undefined || format.indentDelta) {
    const current = typeof next.dockflowIndent === 'number' ? next.dockflowIndent : 0;
    const value = Math.max(
      0,
      Math.min(250, (format.indent ?? current) + (format.indentDelta ?? 0)),
    );
    if (value === 0) delete next.dockflowIndent;
    else next.dockflowIndent = value;
  }
  if (format.orientation !== undefined) {
    if (format.orientation === null) delete next.tr;
    else if (format.orientation === 'vertical') next.tr = { a: 0, v: 1 };
    else next.tr = { a: Math.max(-90, Math.min(90, format.orientation)), v: 0 };
  }
  if (format.textDirection !== undefined) {
    if (format.textDirection === null) delete next.td;
    else next.td = format.textDirection === 'rtl' ? 2 : 1;
  }
  if (format.numberFormat !== undefined) {
    if (format.numberFormat === null) delete next.n;
    else next.n = { pattern: patternFor(format.numberFormat) };
  }
  if (format.decimalsDelta) {
    const current =
      next.n && typeof next.n === 'object'
        ? ((next.n as { pattern?: string }).pattern ?? 'General')
        : 'General';
    const base = current === 'General' ? '0.00' : current;
    next.n = { pattern: adjustDecimals(base, format.decimalsDelta) };
  }
  return next;
}
