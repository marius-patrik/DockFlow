import type ExcelJS from 'exceljs';

export function argbToHex(color?: Partial<ExcelJS.Color>): string | undefined {
  return color?.argb ? `#${color.argb.slice(-6)}` : undefined;
}
