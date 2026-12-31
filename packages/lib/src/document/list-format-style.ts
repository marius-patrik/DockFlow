import { BULLET_STYLES, type ListFormat, NUMBER_FORMATS } from '@dockflow/lib/document/list-format';

/** Inline CSS for the editor rendering of a list format. */
export function listFormatStyle(format: ListFormat, ordered: boolean): string {
  if (ordered) {
    const def = NUMBER_FORMATS.find((entry) => entry.id === format.numberFormat);
    return def && def.id !== 'decimal' ? `list-style-type: ${def.css}` : '';
  }
  if (format.bulletSymbol) return `list-style-type: "${format.bulletSymbol} "`;
  const def = BULLET_STYLES.find((entry) => entry.id === format.bulletStyle);
  return def && def.id !== 'disc' ? `list-style-type: ${def.css}` : '';
}
