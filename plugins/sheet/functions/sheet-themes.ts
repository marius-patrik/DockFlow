import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import {
  officeTheme,
  type SheetTheme,
  type SheetThemeColorSlot,
  type SheetWorkbook,
  sheetThemeSchema,
} from './sheet-model';

/**
 * Page Layout > Themes engine (slice 17, .agents/notes/requirements/sheet-themes.md).
 * Pure over SheetWorkbook: gallery, custom colours/fonts/effects,
 * saved custom themes, and consistent recolouring — colours equal to
 * an old-theme slot (or a tint/shade step of one) remap to the new
 * theme across cells, styles, rules, table styles and tab colours;
 * major/minor theme fonts remap likewise. Non-theme colours/fonts
 * are untouched, matching Excel.
 */

export const THEME_COLOR_SLOTS: SheetThemeColorSlot[] = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
];

/** Excel tint steps shown in colour pickers (light → dark). */
export const THEME_TINT_STEPS = [0.8, 0.6, 0.4, -0.25, -0.5];

type Palette = [
  name: string,
  lt2: string,
  dk2: string,
  accents: [string, string, string, string, string, string],
  majorFont: string,
  minorFont: string,
  effects: SheetTheme['effects'],
];

const PALETTES: Palette[] = [
  [
    'Office 2007-2010',
    '#eeece1',
    '#1f497d',
    ['#4f81bd', '#c0504d', '#9bbb59', '#8064a2', '#4bacc6', '#f79646'],
    'Cambria',
    'Calibri',
    'office',
  ],
  [
    'Facet',
    '#e8e3d9',
    '#3b3b3b',
    ['#1ca8dd', '#f2c500', '#93cddd', '#5b7c99', '#c45911', '#548235'],
    'Trebuchet MS',
    'Trebuchet MS',
    'moderate',
  ],
  [
    'Integral',
    '#d9d9d9',
    '#404040',
    ['#2574a9', '#e67e22', '#27ae60', '#8e44ad', '#c0392b', '#16a085'],
    'Verdana',
    'Verdana',
    'subtle',
  ],
  [
    'Ion',
    '#e7e6e6',
    '#44546a',
    ['#b95512', '#8496b0', '#d2c295', '#6b7c5e', '#a64d79', '#38761d'],
    'Century Gothic',
    'Century Gothic',
    'moderate',
  ],
  [
    'Organic',
    '#e2efda',
    '#375623',
    ['#7f9c4a', '#c55a11', '#bf8f00', '#385723', '#7f6000', '#548235'],
    'Georgia',
    'Georgia',
    'subtle',
  ],
  [
    'Retrospect',
    '#f2e8d5',
    '#594a42',
    ['#c55a11', '#bf8f00', '#7f7f7f', '#385723', '#833c0b', '#375623'],
    'Calibri Light',
    'Calibri',
    'office',
  ],
  [
    'Slice',
    '#ddebf7',
    '#203764',
    ['#2e75b6', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'],
    'Century Gothic',
    'Century Gothic',
    'intense',
  ],
  [
    'Wisp',
    '#e7e6e6',
    '#595959',
    ['#8eaadb', '#f4b183', '#a9d08e', '#ffd966', '#9dc3e6', '#c6e0b4'],
    'Calibri Light',
    'Calibri',
    'subtle',
  ],
  [
    'Banded',
    '#d9e2f3',
    '#2f2f2f',
    ['#4472c4', '#ffc000', '#70ad47', '#ed7d31', '#a5a5a5', '#5b9bd5'],
    'Calibri Light',
    'Calibri',
    'moderate',
  ],
  [
    'Basis',
    '#e7e6e6',
    '#262626',
    ['#d83b01', '#107c10', '#0078d7', '#5c2d91', '#e81123', '#008272'],
    'Segoe UI Semibold',
    'Segoe UI',
    'office',
  ],
  [
    'Berlin',
    '#e7e6e6',
    '#3b3b3b',
    ['#d64541', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad'],
    'Trebuchet MS',
    'Trebuchet MS',
    'intense',
  ],
  [
    'Circuit',
    '#d9d9d9',
    '#1f3864',
    ['#2e75b6', '#00b0f0', '#70ad47', '#ffc000', '#ed7d31', '#7030a0'],
    'Consolas',
    'Consolas',
    'intense',
  ],
  [
    'Damask',
    '#e8e3d9',
    '#4a3b31',
    ['#a64d79', '#c27ba0', '#674ea7', '#3d85c6', '#6aa84f', '#e69138'],
    'Garamond',
    'Garamond',
    'moderate',
  ],
  [
    'Dividend',
    '#ddebf7',
    '#1f4e79',
    ['#2e75b6', '#548235', '#bf8f00', '#833c0b', '#385723', '#7f6000'],
    'Georgia',
    'Calibri',
    'office',
  ],
  [
    'Droplet',
    '#daeef3',
    '#215967',
    ['#31859c', '#93cddd', '#b7dee8', '#e36c0a', '#ffc000', '#77933c'],
    'Trebuchet MS',
    'Trebuchet MS',
    'subtle',
  ],
  [
    'Frame',
    '#e7e6e6',
    '#404040',
    ['#c55a11', '#7f7f7f', '#bf8f00', '#385723', '#375623', '#833c0b'],
    'Calibri Light',
    'Calibri',
    'moderate',
  ],
  [
    'Gallery',
    '#f2f2f2',
    '#262626',
    ['#404040', '#a6a6a6', '#d9d9d9', '#bf8f00', '#833c0b', '#375623'],
    'Georgia',
    'Georgia',
    'subtle',
  ],
  [
    'Metropolitan',
    '#d9d9d9',
    '#262626',
    ['#0070c0', '#00b0f0', '#70ad47', '#ffc000', '#ed7d31', '#7030a0'],
    'Segoe UI Semibold',
    'Segoe UI',
    'moderate',
  ],
  [
    'Parallax',
    '#e7e6e6',
    '#203764',
    ['#2e75b6', '#5b9bd5', '#a5a5a5', '#ffc000', '#ed7d31', '#70ad47'],
    'Calibri Light',
    'Calibri',
    'intense',
  ],
  [
    'Quotable',
    '#f2e8d5',
    '#594a42',
    ['#833c0b', '#bf8f00', '#385723', '#375623', '#7f6000', '#c55a11'],
    'Garamond',
    'Calibri',
    'subtle',
  ],
  [
    'Savon',
    '#e2efda',
    '#375623',
    ['#548235', '#a9d08e', '#ffc000', '#ed7d31', '#5b9bd5', '#a5a5a5'],
    'Calibri Light',
    'Calibri',
    'subtle',
  ],
  [
    'Vapor Trail',
    '#ddebf7',
    '#44546a',
    ['#5b9bd5', '#a5a5a5', '#ffc000', '#ed7d31', '#70ad47', '#4472c4'],
    'Century Gothic',
    'Century Gothic',
    'moderate',
  ],
  [
    'View',
    '#e7e6e6',
    '#262626',
    ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'],
    'Verdana',
    'Verdana',
    'office',
  ],
];

export const THEME_GALLERY: SheetTheme[] = [
  officeTheme(),
  ...PALETTES.map(([name, lt2, dk2, accents, majorFont, minorFont, effects]) => ({
    name,
    colors: {
      lt1: '#ffffff',
      dk1: '#000000',
      lt2,
      dk2,
      accent1: accents[0],
      accent2: accents[1],
      accent3: accents[2],
      accent4: accents[3],
      accent5: accents[4],
      accent6: accents[5],
      hlink: '#0563c1',
      folHlink: '#954f72',
    },
    majorFont,
    minorFont,
    effects,
  })),
];

export function normalizeThemeHex(color: string): string | null {
  const trimmed = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^#[0-9a-f]{8}$/.test(trimmed)) return `#${trimmed.slice(3)}`;
  return null;
}

/** Excel tint: positive mixes toward white, negative toward black. */
export function applyThemeTint(hex: string, tint: number): string {
  const base = normalizeThemeHex(hex) ?? '#000000';
  const n = Number.parseInt(base.slice(1), 16);
  const mix = (channel: number) =>
    Math.round(tint >= 0 ? channel + (255 - channel) * tint : channel * (1 + tint))
      .toString(16)
      .padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}

export function resolveThemeColor(theme: SheetTheme, slot: SheetThemeColorSlot, tint = 0): string {
  return applyThemeTint(theme.colors[slot], tint);
}

/** Slot colours plus their picker tint steps, for UI/MCP readouts. */
export function themeColorSteps(theme: SheetTheme) {
  return THEME_COLOR_SLOTS.map((slot) => ({
    slot,
    color: theme.colors[slot],
    steps: THEME_TINT_STEPS.map((tint) => ({ tint, color: resolveThemeColor(theme, slot, tint) })),
  }));
}

export function themeInfo(workbook: SheetWorkbook) {
  const theme = workbook.theme ?? officeTheme();
  return {
    theme,
    gallery: THEME_GALLERY,
    customThemes: workbook.customThemes ?? [],
    colorSteps: themeColorSteps(theme),
    summary: `${theme.name} · ${theme.majorFont} / ${theme.minorFont} · ${theme.effects}`,
  };
}

const COLOR_KEYS = new Set([
  'rgb',
  'fontColor',
  'fillColor',
  'bg',
  'color',
  'headerFill',
  'headerColor',
  'bandFill',
  'totalFill',
  'tabColor',
]);
const FONT_KEYS = new Set(['ff', 'fontFamily']);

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

export function applyTheme(
  workbook: SheetWorkbook,
  input: { themeId?: string | undefined; theme?: SheetTheme | undefined },
) {
  const theme =
    input.theme ??
    THEME_GALLERY.find((entry) => entry.name === input.themeId) ??
    (workbook.customThemes ?? []).find((entry) => entry.name === input.themeId);
  if (!theme) throw new Error(`Theme not found: ${input.themeId ?? '(none)'}`);
  return applyThemeToWorkbook(workbook, theme);
}

function customised(workbook: SheetWorkbook, patch: PartialUndefined<SheetTheme>) {
  const current = workbook.theme ?? officeTheme();
  const next: SheetTheme = {
    ...current,
    ...omitUndefined(patch),
    colors: { ...current.colors, ...(patch.colors ?? {}) },
    name:
      patch.name ??
      (current.name.endsWith(' (custom)') ? current.name : `${current.name} (custom)`),
  };
  return applyThemeToWorkbook(workbook, next);
}

export function setThemeColors(
  workbook: SheetWorkbook,
  input: {
    colors: PartialUndefined<Record<SheetThemeColorSlot, string>>;
    name?: string | undefined;
  },
) {
  const colors: Partial<Record<SheetThemeColorSlot, string>> = {};
  for (const [slot, value] of Object.entries(input.colors)) {
    if (value === undefined) continue;
    const normalized = value ? normalizeThemeHex(value) : null;
    if (!normalized) throw new Error(`Invalid colour for ${slot}: ${value}`);
    colors[slot as SheetThemeColorSlot] = normalized;
  }
  return customised(workbook, { colors: colors as SheetTheme['colors'], name: input.name });
}

export function setThemeFonts(
  workbook: SheetWorkbook,
  input: {
    majorFont?: string | undefined;
    minorFont?: string | undefined;
    name?: string | undefined;
  },
) {
  return customised(workbook, {
    majorFont: input.majorFont?.trim() || undefined,
    minorFont: input.minorFont?.trim() || undefined,
    name: input.name,
  });
}

export function setThemeEffects(
  workbook: SheetWorkbook,
  input: { effects: SheetTheme['effects']; name?: string | undefined },
) {
  return customised(workbook, { effects: input.effects, name: input.name });
}

export function saveCustomTheme(workbook: SheetWorkbook, input: { name: string }) {
  const name = input.name.trim();
  if (!name) throw new Error('Theme name is required');
  if (THEME_GALLERY.some((entry) => entry.name === name))
    throw new Error(`"${name}" is a built-in theme name`);
  const clone = structuredClone(workbook);
  const saved: SheetTheme = { ...(clone.theme ?? officeTheme()), name };
  clone.customThemes = [
    ...(clone.customThemes ?? []).filter((entry) => entry.name !== name),
    saved,
  ].slice(-64);
  clone.theme = saved;
  return { workbook: clone, saved };
}

export function deleteCustomTheme(workbook: SheetWorkbook, input: { name: string }) {
  const clone = structuredClone(workbook);
  const before = (clone.customThemes ?? []).length;
  clone.customThemes = (clone.customThemes ?? []).filter((entry) => entry.name !== input.name);
  if (clone.customThemes.length === before)
    throw new Error(`Custom theme not found: ${input.name}`);
  return { workbook: clone };
}
