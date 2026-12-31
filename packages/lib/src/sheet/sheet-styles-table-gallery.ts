import { TABLE_ACCENTS, type TableStyleEntry } from '@dockflow/lib/sheet/sheet-styles';
import { tint } from '@dockflow/lib/sheet/tint';

export function tableGallery(): TableStyleEntry[] {
  const styles: TableStyleEntry[] = [];
  // Light 1-21: white header, accent underline + light banding.
  for (let i = 1; i <= 21; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `light-${i}`,
      name: `Table Style Light ${i}`,
      kind: 'light',
      headerFill: '#ffffff',
      headerColor: accent === '#000000' ? '#000000' : accent,
      bandFill: tint(accent === '#000000' ? '#bfbfbf' : accent, 0.85),
    });
  }
  // Medium 1-28: solid accent header, white text, tinted banding.
  for (let i = 1; i <= 28; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `medium-${i}`,
      name: `Table Style Medium ${i}`,
      kind: 'medium',
      headerFill: accent,
      headerColor: '#ffffff',
      bandFill: tint(accent, 0.8),
      totalFill: tint(accent, 0.6),
    });
  }
  // Dark 1-11: near-black header, grey banding.
  for (let i = 1; i <= 11; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `dark-${i}`,
      name: `Table Style Dark ${i}`,
      kind: 'dark',
      headerFill: '#262626',
      headerColor: '#ffffff',
      bandFill: tint(accent === '#000000' ? '#808080' : accent, 0.75),
      totalFill: '#404040',
    });
  }
  return styles;
}
