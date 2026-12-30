import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import { BORDER_STYLE_BY_CODE } from '@dockflow/plugin-sheet/functions/sheet-styles';

/** Decode a resolved Univer style object into a format patch. */
export function patchFromStyleObject(style: Record<string, unknown>): SheetFormatPatch {
  const patch: SheetFormatPatch = {};
  if (typeof style.ff === 'string') patch.fontFamily = style.ff;
  if (typeof style.fs === 'number') patch.fontSize = style.fs;
  if (style.bl !== undefined) patch.bold = style.bl === 1;
  if (style.it !== undefined) patch.italic = style.it === 1;
  const ul = style.ul as { t?: number } | undefined;
  if (ul?.t) {
    patch.underline =
      ({ 12: 'single', 10: 'double', 18: 'singleAccounting', 19: 'doubleAccounting' } as const)[
        ul.t as 12
      ] ?? 'single';
  }
  if (style.st) patch.strikethrough = true;
  if (style.va === 2) patch.baseline = 'subscript';
  if (style.va === 3) patch.baseline = 'superscript';
  const rgb = (value: unknown) =>
    value && typeof value === 'object' && typeof (value as { rgb?: unknown }).rgb === 'string'
      ? ((value as { rgb: string }).rgb as string)
      : undefined;
  const fontColor = rgb(style.cl);
  if (fontColor) patch.fontColor = fontColor;
  const fillColor = rgb(style.bg);
  if (fillColor) patch.fillColor = fillColor;
  const horizontal = {
    1: 'left',
    2: 'center',
    3: 'right',
    4: 'justify',
    6: 'distributed',
  } as const;
  if (typeof style.ht === 'number' && horizontal[style.ht as 1]) {
    patch.horizontal = horizontal[style.ht as 1];
  }
  if (typeof style.dockflowHorizontal === 'string') {
    patch.horizontal = style.dockflowHorizontal as SheetFormatPatch['horizontal'];
  }
  const vertical = { 1: 'top', 2: 'middle', 3: 'bottom' } as const;
  if (typeof style.vt === 'number' && vertical[style.vt as 1])
    patch.vertical = vertical[style.vt as 1];
  if (typeof style.dockflowVertical === 'string') {
    patch.vertical = style.dockflowVertical as SheetFormatPatch['vertical'];
  }
  if (style.tb === 3) patch.wrap = true;
  if (style.stf === 1) patch.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') patch.indent = style.dockflowIndent;
  const tr = style.tr as { a?: number; v?: number } | undefined;
  if (tr?.v === 1) patch.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) patch.orientation = tr.a;
  if (style.td === 1) patch.textDirection = 'ltr';
  if (style.td === 2) patch.textDirection = 'rtl';
  const pattern = (style.n as { pattern?: string } | undefined)?.pattern;
  if (pattern) patch.numberFormat = pattern;
  const bd = style.bd as Record<string, { s?: number; cl?: unknown }> | undefined;
  if (bd && Object.keys(bd).length) {
    const first = Object.values(bd)[0];
    patch.border = {
      style: (first?.s && BORDER_STYLE_BY_CODE[first.s]) || 'thin',
      color: rgb(first?.cl) ?? '#000000',
      edges: {
        top: Boolean(bd.t),
        right: Boolean(bd.r),
        bottom: Boolean(bd.b),
        left: Boolean(bd.l),
        diagonalDown: Boolean(bd.tl_br),
        diagonalUp: Boolean(bd.bl_tr),
      },
    };
  }
  return patch;
}
