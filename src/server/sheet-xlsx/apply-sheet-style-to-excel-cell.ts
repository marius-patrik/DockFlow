import type ExcelJS from 'exceljs';

export function applySheetStyleToExcelCell(cell: ExcelJS.Cell, style: Record<string, unknown>) {
  const font: Partial<ExcelJS.Font> = {};
  if (typeof style.ff === 'string') font.name = style.ff;
  if (typeof style.fs === 'number') font.size = style.fs;
  if (style.bl) font.bold = true;
  if (style.it) font.italic = true;
  if (style.ul) font.underline = true;
  if (style.st) font.strike = true;
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) font.color = { argb: `FF${cl.rgb.replace('#', '')}` };
  if (Object.keys(font).length) cell.font = font;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${bg.rgb.replace('#', '')}` },
    };
  }
  const al = style.al as { ht?: number; vt?: number; tb?: number } | undefined;
  if (al) {
    cell.alignment = {
      horizontal: ({ 1: 'left', 2: 'center', 3: 'right' } as const)[al.ht as 1],
      vertical: ({ 1: 'top', 2: 'middle', 3: 'bottom' } as const)[al.vt as 1],
      wrapText: al.tb === 3,
    };
  }
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) cell.numFmt = n.pattern;
}
