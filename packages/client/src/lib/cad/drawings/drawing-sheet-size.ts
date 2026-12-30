import type { CadDrawingSheet } from '../../cad-types';
import { DRAWING_SHEET_PRESETS } from './drawing-types';

export function drawingSheetSize(sheet: CadDrawingSheet): { widthMm: number; heightMm: number } {
  const preset = DRAWING_SHEET_PRESETS[sheet.preset] ?? { widthMm: 420, heightMm: 297 };
  let widthMm = sheet.preset === 'custom' ? (sheet.customWidthMm ?? 420) : preset.widthMm;
  let heightMm = sheet.preset === 'custom' ? (sheet.customHeightMm ?? 297) : preset.heightMm;
  if (sheet.orientation === 'portrait' && widthMm > heightMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  if (sheet.orientation === 'landscape' && heightMm > widthMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  return { widthMm, heightMm };
}
