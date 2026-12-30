import { BULLET_STYLES, type ListFormat } from './list-format';
import { toRoman } from './list-format-to-roman';
import { toAlpha } from './to-alpha';

/**
 * Marker label for one item: `path` is the 1-based index at each
 * nesting level (legal multilevel joins the whole path).
 */
export function listMarkerLabel(format: ListFormat, ordered: boolean, path: number[]): string {
  if (!ordered) {
    if (format.bulletSymbol) return format.bulletSymbol;
    return BULLET_STYLES.find((entry) => entry.id === format.bulletStyle)?.symbol ?? '•';
  }
  const value = (format.start ?? 1) + (path[path.length - 1] ?? 1) - 1;
  if (format.multilevel) {
    const head = path.slice(0, -1);
    return `${[...head, value].map((part) => String(part).padStart(1, '0')).join('.')}.`;
  }
  switch (format.numberFormat ?? 'decimal') {
    case 'decimalParen':
      return `${value})`;
    case 'lowerAlpha':
      return `${toAlpha(value)})`;
    case 'upperAlpha':
      return `${toAlpha(value).toUpperCase()}.`;
    case 'lowerRoman':
      return `${toRoman(value).toLowerCase()}.`;
    case 'upperRoman':
      return `${toRoman(value)}.`;
    case 'padded':
      return `${String(value).padStart(2, '0')}.`;
    default:
      return `${value}.`;
  }
}
