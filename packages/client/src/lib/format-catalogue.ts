import {
  BORDER_STYLE_CODE,
  SHEET_FONTS,
  SHEET_NUMBER_FORMATS,
  type SheetBorderPreset,
  type SheetBorderStyle,
} from '@dockflow/plugin-sheet/functions/sheet-format';

export function formatCatalogue() {
  return {
    fonts: SHEET_FONTS,
    numberFormats: SHEET_NUMBER_FORMATS,
    borderPresets: [
      'none',
      'bottom',
      'top',
      'left',
      'right',
      'all',
      'outside',
      'thickBox',
      'doubleBottom',
      'inside',
      'insideHorizontal',
      'insideVertical',
    ] as SheetBorderPreset[],
    borderStyles: Object.keys(BORDER_STYLE_CODE) as SheetBorderStyle[],
  };
}
