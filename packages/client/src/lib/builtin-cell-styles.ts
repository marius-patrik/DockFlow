import { SHEET_BUILT_IN_CELL_STYLES } from '@dockflow/plugin-sheet/functions/sheet-cell-style-catalogue';
import { ACCENT_COLORS } from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import type { SheetCellStyle } from '@dockflow/plugin-sheet/functions/sheet-model';
import { mirrorPatch } from './sheet-cell-styles-mirror-patch';

function tint(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The one built-in catalogue: the Excel gallery data in
 * sheet-cell-style-catalogue ('20% - Accent1', Hyperlink, Comma [0],
 * category keys the gallery translates) plus the names only the
 * slice-15 gallery carried ('Accent1 20%' variants, Output), so a
 * style from either surface resolves, previews and applies.
 */
export function builtinCellStyles(): SheetCellStyle[] {
  const styles = structuredClone(SHEET_BUILT_IN_CELL_STYLES);
  styles.push({
    name: 'Output',
    builtIn: true,
    category: 'dataModel',
    format: {
      bold: true,
      fontColor: '#3f3f3f',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    },
  });
  ACCENT_COLORS.forEach((accent, index) => {
    for (const percent of [20, 40, 60]) {
      styles.push({
        name: `Accent${index + 1} ${percent}%`,
        builtIn: true,
        category: 'themed',
        format: { fontColor: '#262626', fillColor: tint(accent, 1 - percent / 100) },
      });
    }
  });
  return styles.map((style) => mirrorPatch(style));
}
