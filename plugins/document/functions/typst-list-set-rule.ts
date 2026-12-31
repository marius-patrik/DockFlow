import { hasListFormat } from './has-list-format';
import { BULLET_STYLES, type ListFormat, NUMBER_FORMATS } from './list-format';

/**
 * Typst `#set` rule scoping a styled list, or null for a plain list
 * (which serialises as bare `-`/`+` markup). Inverse is
 * listFormatFromTypstSet in the parser.
 */
export function typstListSetRule(format: ListFormat, ordered: boolean): string | null {
  if (!hasListFormat(format, ordered)) return null;
  if (!ordered) {
    const symbol =
      format.bulletSymbol ??
      BULLET_STYLES.find((entry) => entry.id === format.bulletStyle)?.symbol ??
      '•';
    return symbol === '' ? '#set list(marker: [])' : `#set list(marker: [${symbol}])`;
  }
  const args: string[] = [];
  if (format.multilevel) {
    args.push('numbering: "1.1."', 'full: true');
  } else if (format.numberFormat && format.numberFormat !== 'decimal') {
    const def = NUMBER_FORMATS.find((entry) => entry.id === format.numberFormat);
    if (def) args.push(`numbering: "${def.typst}"`);
  }
  if (format.start !== null && format.start !== 1) args.push(`start: ${format.start}`);
  return args.length ? `#set enum(${args.join(', ')})` : null;
}
