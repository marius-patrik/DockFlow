import {
  officeTheme,
  type SheetTheme,
  type SheetThemeColorSlot,
} from '@dockflow/lib/sheet/sheet-model';

/**
 * Page Layout > Themes engine (slice 17, .agents/requirements/sheet-themes.md).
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

export const COLOR_KEYS = new Set([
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

export const FONT_KEYS = new Set(['ff', 'fontFamily']);

export { applyTheme } from '@dockflow/lib/sheet/apply-theme';
export { deleteCustomTheme } from '@dockflow/lib/sheet/delete-custom-theme';
export { saveCustomTheme } from '@dockflow/lib/sheet/save-custom-theme';
export { setThemeColors } from '@dockflow/lib/sheet/set-theme-colors';
export { setThemeEffects } from '@dockflow/lib/sheet/set-theme-effects';
export { setThemeFonts } from '@dockflow/lib/sheet/set-theme-fonts';
