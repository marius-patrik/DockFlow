import { normalizeThemeHex } from '@dockflow/lib/sheet/normalize-theme-hex';
import { resolveThemeColor } from '@dockflow/lib/sheet/resolve-theme-color';
import {
  officeTheme,
  type SheetTheme,
  type SheetWorkbook,
  sheetThemeSchema,
} from '@dockflow/lib/sheet/sheet-model';
import {
  COLOR_KEYS,
  FONT_KEYS,
  THEME_COLOR_SLOTS,
  THEME_TINT_STEPS,
} from '@dockflow/lib/sheet/sheet-themes';

/** Old slot colour (+ tint steps) → new slot colour at the same step. */
function buildColorRemap(from: SheetTheme, to: SheetTheme): Map<string, string> {
  const remap = new Map<string, string>();
  for (const slot of THEME_COLOR_SLOTS) {
    for (const tint of [0, ...THEME_TINT_STEPS]) {
      const oldColor = resolveThemeColor(from, slot, tint);
      const newColor = resolveThemeColor(to, slot, tint);
      if (oldColor !== newColor && !remap.has(oldColor)) remap.set(oldColor, newColor);
    }
  }
  return remap;
}

function remapValue(
  value: unknown,
  colors: Map<string, string>,
  fonts: Map<string, string>,
  counter: { recoloured: number; refonted: number },
  key?: string,
): unknown {
  if (typeof value === 'string') {
    if (key && COLOR_KEYS.has(key)) {
      const normalized = normalizeThemeHex(value);
      const next = normalized ? colors.get(normalized) : undefined;
      if (next) {
        counter.recoloured += 1;
        return next;
      }
    }
    if (key && FONT_KEYS.has(key)) {
      const next = fonts.get(value);
      if (next) {
        counter.refonted += 1;
        return next;
      }
    }
    return value;
  }
  if (Array.isArray(value))
    return value.map((item) => remapValue(item, colors, fonts, counter, key));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      // { rgb: '#…' } colour objects and bare hex under colour keys.
      out[childKey] =
        childKey === 'bg' || childKey === 'cl'
          ? remapValue(child, colors, fonts, counter, childKey)
          : remapValue(child, colors, fonts, counter, childKey);
    }
    return out;
  }
  return value;
}

/**
 * Apply `next` theme: recolour/refont everything bound to the old
 * theme, then store the new theme. Returns change counts.
 */
export function applyThemeToWorkbook(
  workbook: SheetWorkbook,
  next: SheetTheme,
): { workbook: SheetWorkbook; recoloured: number; refonted: number } {
  const theme = sheetThemeSchema.parse(next);
  const from = workbook.theme ?? officeTheme();
  const colors = buildColorRemap(from, theme);
  const fonts = new Map<string, string>();
  if (from.majorFont !== theme.majorFont) fonts.set(from.majorFont, theme.majorFont);
  if (from.minorFont !== theme.minorFont && !fonts.has(from.minorFont))
    fonts.set(from.minorFont, theme.minorFont);
  const counter = { recoloured: 0, refonted: 0 };
  const clone = structuredClone(workbook);
  clone.styles = remapValue(clone.styles, colors, fonts, counter) as SheetWorkbook['styles'];
  clone.cellStyles = remapValue(
    clone.cellStyles,
    colors,
    fonts,
    counter,
  ) as SheetWorkbook['cellStyles'];
  clone.tableStyles = remapValue(
    clone.tableStyles,
    colors,
    fonts,
    counter,
  ) as SheetWorkbook['tableStyles'];
  for (const sheet of Object.values(clone.sheets)) {
    if (sheet.tabColor) {
      const normalized = normalizeThemeHex(sheet.tabColor);
      const mapped = normalized ? colors.get(normalized) : undefined;
      if (mapped) {
        sheet.tabColor = mapped;
        counter.recoloured += 1;
      }
    }
    for (const row of Object.values(sheet.cellData)) {
      for (const cell of Object.values(row)) {
        if (cell.s && typeof cell.s === 'object')
          cell.s = remapValue(cell.s, colors, fonts, counter) as Record<string, unknown>;
      }
    }
    sheet.conditionalFormats = remapValue(
      sheet.conditionalFormats,
      colors,
      fonts,
      counter,
    ) as typeof sheet.conditionalFormats;
  }
  clone.theme = theme;
  return { workbook: clone, ...counter };
}
