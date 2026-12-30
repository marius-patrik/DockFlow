import {
  BORDER_BY_CODE,
  BORDER_EDGE_KEYS,
  type BorderEdgeName,
  HORIZONTAL_BY_CODE,
  HORIZONTAL_VALUES,
  UNDERLINE_BY_CODE,
  VERTICAL_BY_CODE,
  VERTICAL_VALUES,
} from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import type { SheetBorderStyle } from '@dockflow/plugin-sheet/functions/sheet-format';
import type { SheetCellStyleFormat } from '@dockflow/plugin-sheet/functions/sheet-model';

function borderFormatFromStyleObject(
  style: Record<string, unknown>,
): SheetCellStyleFormat['border'] | undefined {
  const bd = style.bd as Record<string, { s?: number; cl?: { rgb?: string } }> | undefined;
  if (!bd || !Object.keys(bd).length) return undefined;
  const edges: Partial<Record<BorderEdgeName, boolean>> = {};
  let borderStyle: SheetBorderStyle | undefined;
  let borderColor: string | undefined;
  for (const [key, edgeName] of BORDER_EDGE_KEYS) {
    const edge = bd[key];
    if (!edge?.s) continue;
    edges[edgeName] = true;
    borderStyle ??= BORDER_BY_CODE[edge.s] ?? 'thin';
    borderColor ??= edge.cl?.rgb;
  }
  if (!Object.keys(edges).length) return undefined;
  return {
    edges,
    ...(borderStyle ? { style: borderStyle } : {}),
    ...(borderColor ? { color: borderColor } : {}),
  };
}

function applyAlignmentToFormat(
  style: Record<string, unknown>,
  format: SheetCellStyleFormat,
): void {
  if (
    typeof style.dockflowHorizontal === 'string' &&
    (HORIZONTAL_VALUES as readonly string[]).includes(style.dockflowHorizontal)
  ) {
    format.horizontal = style.dockflowHorizontal as SheetCellStyleFormat['horizontal'];
  } else if (typeof style.ht === 'number' && HORIZONTAL_BY_CODE[style.ht]) {
    format.horizontal = HORIZONTAL_BY_CODE[style.ht];
  }
  if (
    typeof style.dockflowVertical === 'string' &&
    (VERTICAL_VALUES as readonly string[]).includes(style.dockflowVertical)
  ) {
    format.vertical = style.dockflowVertical as SheetCellStyleFormat['vertical'];
  } else if (typeof style.vt === 'number' && VERTICAL_BY_CODE[style.vt]) {
    format.vertical = VERTICAL_BY_CODE[style.vt];
  }
  if (style.tb === 3) format.wrap = true;
  if (style.stf) format.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') format.indent = style.dockflowIndent;
  const tr = style.tr as { a?: number; v?: number } | undefined;
  if (tr?.v) format.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) format.orientation = tr.a;
  if (style.td === 2) format.textDirection = 'rtl';
  if (style.td === 1) format.textDirection = 'ltr';
}

/** Inverse of the slice-11 style encoding, for new-style-from-selection. */
export function cellStyleFormatFromCellStyle(style: Record<string, unknown>): SheetCellStyleFormat {
  const format: SheetCellStyleFormat = {};
  if (typeof style.ff === 'string') format.fontFamily = style.ff;
  if (typeof style.fs === 'number') format.fontSize = style.fs;
  if (style.bl !== undefined) format.bold = Boolean(style.bl);
  if (style.it !== undefined) format.italic = Boolean(style.it);
  const ul = style.ul as { s?: number; t?: number } | undefined;
  if (ul?.s) format.underline = UNDERLINE_BY_CODE[ul.t ?? 12] ?? 'single';
  const st = style.st as { s?: number } | undefined;
  if (st?.s) format.strikethrough = true;
  if (style.va === 3) format.baseline = 'superscript';
  if (style.va === 2) format.baseline = 'subscript';
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) format.fontColor = cl.rgb;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) format.fillColor = bg.rgb;
  const border = borderFormatFromStyleObject(style);
  if (border) format.border = border;
  applyAlignmentToFormat(style, format);
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) format.numberFormat = n.pattern;
  return format;
}
