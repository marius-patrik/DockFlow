import type { CellStyleEntry } from '@dockflow/plugin-sheet/functions/sheet-styles';
import type { CSSProperties } from 'react';

export function previewStyle(style: CellStyleEntry): CSSProperties {
  const format = style.patch;
  const borderColor = format.border?.color ?? '#7f7f7f';
  const preset = format.border?.preset;
  return {
    backgroundColor: format.fillColor ?? undefined,
    color: format.fontColor ?? undefined,
    fontWeight: format.bold ? 700 : undefined,
    fontStyle: format.italic ? 'italic' : undefined,
    fontFamily: format.fontFamily ?? undefined,
    fontSize: format.fontSize ? Math.min(16, Math.max(10, format.fontSize)) : undefined,
    textDecoration: format.underline && format.underline !== 'none' ? 'underline' : undefined,
    textAlign:
      format.horizontal === 'center'
        ? 'center'
        : format.horizontal === 'right'
          ? 'right'
          : undefined,
    border:
      preset === 'all' || preset === 'outside' || preset === 'thickBox'
        ? `1px solid ${borderColor}`
        : undefined,
    borderBottom: preset === 'bottom' ? `2px solid ${borderColor}` : undefined,
    borderTop: preset === 'top' ? `1px solid ${borderColor}` : undefined,
  };
}
