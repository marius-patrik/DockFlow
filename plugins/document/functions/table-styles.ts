/**
 * Built-in table-style gallery (Word parity §13/§14): the full Word set —
 * Plain 7 / Light 21 / Medium 49 / Dark 7, Shading/List/Grid families in
 * each theme Accent 1–6. Pure data + gallery grouping; resolution lives in
 * tables.ts. The original seven ids stay first so stored documents keep
 * resolving.
 */

export type TableStyleFamily = 'plain' | 'light' | 'medium' | 'dark';

export interface TableStyle {
  id: string;
  /** Word built-in gallery name, e.g. "Light Shading Accent 1". */
  name: string;
  family: TableStyleFamily;
  headerShading: string | null;
  bandedShading: string | null;
  totalShading: string | null;
  firstColumnShading: string | null;
  headerBold: boolean;
  totalBold: boolean;
  borderColour: string;
  borderWidthPt: number;
}

/** Office theme accent colours (Accent 1–6) behind Word's built-in gallery. */
const TABLE_STYLE_ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

export const TABLE_STYLES: TableStyle[] = [
  {
    id: 'plain',
    name: 'Plain Table 1',
    family: 'plain',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#bfbfbf',
    borderWidthPt: 0.5,
  },
  {
    id: 'grid',
    name: 'Table Grid',
    family: 'plain',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: false,
    totalBold: false,
    borderColour: '#000000',
    borderWidthPt: 0.5,
  },
  {
    id: 'light-shading',
    name: 'Light Shading',
    family: 'light',
    headerShading: '#4472c4',
    bandedShading: '#d9e2f3',
    totalShading: '#b4c6e7',
    firstColumnShading: '#d9e2f3',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'light-grid-accent',
    name: 'Light Grid Accent 1',
    family: 'light',
    headerShading: '#ddebf7',
    bandedShading: null,
    totalShading: '#ddebf7',
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#5b9bd5',
    borderWidthPt: 0.5,
  },
  {
    id: 'medium-shading',
    name: 'Medium Shading 1',
    family: 'medium',
    headerShading: '#2e75b6',
    bandedShading: '#bdd7ee',
    totalShading: '#9dc3e6',
    firstColumnShading: '#bdd7ee',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'medium-grid',
    name: 'Medium Grid 1',
    family: 'medium',
    headerShading: '#8496b0',
    bandedShading: '#d6dce4',
    totalShading: '#aeb9ca',
    firstColumnShading: '#d6dce4',
    headerBold: true,
    totalBold: true,
    borderColour: '#44546a',
    borderWidthPt: 0.75,
  },
  {
    id: 'dark-list',
    name: 'Dark List',
    family: 'dark',
    headerShading: '#262626',
    bandedShading: '#e7e6e6',
    totalShading: '#bfbfbf',
    firstColumnShading: '#e7e6e6',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  ...builtinAccentTableStyles(),
];

/** Mix a hex colour toward white (amount>0) or black (amount<0). */
function tint(hex: string, amount: number): string {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16);
    const target = amount >= 0 ? 255 : 0;
    return Math.round(value + (target - value) * Math.abs(amount))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

type TableStyleSeed = Omit<TableStyle, 'id' | 'name' | 'family'>;

function accentStyles(
  family: TableStyleFamily,
  label: string,
  seed: (accent: string) => TableStyleSeed,
): TableStyle[] {
  return TABLE_STYLE_ACCENTS.map((accent, index) => ({
    id: `${label.toLowerCase().replaceAll(' ', '-')}-accent-${index + 1}`,
    name: `${label} Accent ${index + 1}`,
    family,
    ...seed(accent),
  }));
}

/**
 * The rest of Word's built-in table-style gallery (§13): Plain Table 2–5,
 * Table Grid Light, and the Light/Medium/Dark Shading, List and Grid
 * families in each theme accent. The seven original ids above stay first
 * so stored documents keep resolving.
 */
function builtinAccentTableStyles(): TableStyle[] {
  const shading = (accent: string, header: number, banded: number): TableStyleSeed => ({
    headerShading: tint(accent, header),
    bandedShading: tint(accent, banded),
    totalShading: tint(accent, banded - 0.18),
    firstColumnShading: tint(accent, banded),
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  });
  const list = (accent: string, header: number): TableStyleSeed => ({
    headerShading: tint(accent, header),
    bandedShading: tint(accent, 0.88),
    totalShading: tint(accent, 0.72),
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: tint(accent, 0.55),
    borderWidthPt: 0.5,
  });
  const gridStyle = (accent: string): TableStyleSeed => ({
    headerShading: tint(accent, 0.82),
    bandedShading: null,
    totalShading: tint(accent, 0.82),
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: accent,
    borderWidthPt: 0.5,
  });
  const plainTables: TableStyle[] = [2, 3, 4, 5].map((n) => ({
    id: `plain-${n}`,
    name: `Plain Table ${n}`,
    family: 'plain' as const,
    headerShading: n >= 4 ? '#d9d9d9' : null,
    bandedShading: n % 2 === 1 ? '#f2f2f2' : null,
    totalShading: n >= 4 ? '#bfbfbf' : null,
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: n === 2 ? '#ffffff' : '#bfbfbf',
    borderWidthPt: 0.5,
  }));
  const single = (
    id: string,
    name: string,
    family: TableStyleFamily,
    seed: TableStyleSeed,
  ): TableStyle => ({ id, name, family, ...seed });
  const grey = '#595959';
  return [
    ...plainTables,
    single('grid-light', 'Table Grid Light', 'plain', {
      headerShading: null,
      bandedShading: null,
      totalShading: null,
      firstColumnShading: null,
      headerBold: false,
      totalBold: false,
      borderColour: '#d9d9d9',
      borderWidthPt: 0.5,
    }),
    ...accentStyles('light', 'Light Shading', (accent) => shading(accent, 0, 0.82)),
    single('light-list', 'Light List', 'light', list(grey, 0.25)),
    ...accentStyles('light', 'Light List', (accent) => list(accent, 0.45)),
    single('light-grid', 'Light Grid', 'light', gridStyle(grey)),
    // Light Grid Accent 1 is the legacy `light-grid-accent` entry above.
    ...accentStyles('light', 'Light Grid', gridStyle).slice(1),
    single('medium-shading-2', 'Medium Shading 2', 'medium', shading(grey, -0.1, 0.72)),
    ...accentStyles('medium', 'Medium Shading 1', (accent) => shading(accent, -0.18, 0.62)),
    ...accentStyles('medium', 'Medium Shading 2', (accent) => shading(accent, -0.38, 0.45)),
    single('medium-list-1', 'Medium List 1', 'medium', list(grey, -0.1)),
    single('medium-list-2', 'Medium List 2', 'medium', list(grey, -0.3)),
    ...accentStyles('medium', 'Medium List 1', (accent) => list(accent, 0)),
    ...accentStyles('medium', 'Medium List 2', (accent) => list(accent, -0.25)),
    single('medium-grid-2', 'Medium Grid 2', 'medium', {
      ...gridStyle(grey),
      bandedShading: '#e7e6e6',
    }),
    single('medium-grid-3', 'Medium Grid 3', 'medium', {
      ...gridStyle(grey),
      headerShading: '#404040',
      bandedShading: '#d9d9d9',
    }),
    ...accentStyles('medium', 'Medium Grid 1', (accent) => ({
      ...gridStyle(accent),
      headerShading: tint(accent, -0.15),
      bandedShading: tint(accent, 0.78),
    })),
    ...accentStyles('medium', 'Medium Grid 2', (accent) => ({
      ...gridStyle(accent),
      headerShading: tint(accent, -0.3),
      bandedShading: tint(accent, 0.62),
    })),
    ...accentStyles('medium', 'Medium Grid 3', (accent) => ({
      ...gridStyle(accent),
      headerShading: tint(accent, -0.45),
      bandedShading: tint(accent, 0.45),
    })),
    ...accentStyles('dark', 'Dark List', (accent) => list(accent, -0.45)),
  ];
}

/** Gallery grouping for pickers: families in Word order, styles as listed. */
export function tableStyleGallery(): { family: TableStyleFamily; styles: TableStyle[] }[] {
  return (['plain', 'light', 'medium', 'dark'] as const).map((family) => ({
    family,
    styles: TABLE_STYLES.filter((style) => style.family === family),
  }));
}
