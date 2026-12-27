import type ExcelJS from 'exceljs';

const BORDER_STYLE_NAME: Record<number, string> = {
  1: 'thin',
  2: 'hair',
  3: 'dotted',
  4: 'dashed',
  5: 'dashDot',
  6: 'dashDotDot',
  7: 'double',
  8: 'medium',
  9: 'mediumDashed',
  10: 'mediumDashDot',
  11: 'mediumDashDotDot',
  12: 'slantDashDot',
  13: 'thick',
};

function argb(rgb: string): string {
  return `FF${rgb.replace('#', '').toUpperCase()}`;
}

export function applySheetStyleToExcelCell(cell: ExcelJS.Cell, style: Record<string, unknown>) {
  const font: Partial<ExcelJS.Font> = {};
  if (typeof style.ff === 'string') font.name = style.ff;
  if (typeof style.fs === 'number') font.size = style.fs;
  if (style.bl) font.bold = true;
  if (style.it) font.italic = true;
  const ul = style.ul as { s?: number; t?: number } | undefined;
  if (ul?.s) {
    font.underline = (
      { 10: 'double', 18: 'singleAccounting', 19: 'doubleAccounting' } as Record<number, string>
    )[ul.t ?? 12] as ExcelJS.Font['underline'];
    if (!font.underline) font.underline = true;
  }
  const st = style.st as { s?: number } | undefined;
  if (st?.s) font.strike = true;
  if (style.va === 3) font.superscript = true;
  if (style.va === 2) font.subscript = true;
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) font.color = { argb: argb(cl.rgb) };
  if (Object.keys(font).length) cell.font = font;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(bg.rgb) } };
  }
  const bd = style.bd as Record<string, { s?: number; cl?: { rgb?: string } }> | undefined;
  if (bd) {
    const edge = (key: string) => {
      const found = bd[key];
      if (!found?.s) return undefined;
      return {
        style: (BORDER_STYLE_NAME[found.s] ?? 'thin') as ExcelJS.BorderStyle,
        color: found.cl?.rgb ? { argb: argb(found.cl.rgb) } : undefined,
      };
    };
    const border: Record<string, unknown> = {};
    for (const [key, name] of [
      ['t', 'top'],
      ['r', 'right'],
      ['b', 'bottom'],
      ['l', 'left'],
    ] as const) {
      const value = edge(key);
      if (value) border[name] = value;
    }
    const diagonalDown = edge('tl_br');
    const diagonalUp = edge('bl_tr');
    if (diagonalDown || diagonalUp) {
      border.diagonal = {
        ...(diagonalDown ?? diagonalUp),
        down: Boolean(diagonalDown),
        up: Boolean(diagonalUp),
      };
    }
    if (Object.keys(border).length) cell.border = border as ExcelJS.Borders;
  }
  const horizontal =
    typeof style.dockflowHorizontal === 'string'
      ? style.dockflowHorizontal
      : ({ 1: 'left', 2: 'center', 3: 'right', 4: 'justify', 6: 'distributed' } as const)[
          style.ht as 1
        ];
  const vertical =
    typeof style.dockflowVertical === 'string'
      ? style.dockflowVertical
      : ({ 1: 'top', 2: 'middle', 3: 'bottom' } as const)[style.vt as 1];
  const tr = style.tr as { a?: number; v?: number } | undefined;
  const alignment: Partial<ExcelJS.Alignment> = {};
  if (horizontal) alignment.horizontal = horizontal as ExcelJS.Alignment['horizontal'];
  if (vertical) alignment.vertical = vertical as ExcelJS.Alignment['vertical'];
  if (style.tb === 3) alignment.wrapText = true;
  if (style.stf) alignment.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') alignment.indent = style.dockflowIndent;
  if (tr?.v) alignment.textRotation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) alignment.textRotation = tr.a;
  if (style.td === 2) alignment.readingOrder = 'rtl';
  if (style.td === 1) alignment.readingOrder = 'ltr';
  if (Object.keys(alignment).length) cell.alignment = alignment as ExcelJS.Alignment;
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) cell.numFmt = n.pattern;
}
