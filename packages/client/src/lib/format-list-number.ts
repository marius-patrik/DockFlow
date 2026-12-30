import type { NumberStyle } from '@dockflow/plugin-slide/functions/slide-paragraph';
import { toAlpha } from './to-alpha';
import { toRoman } from './to-roman';

/** Marker text for the n-th item (n is the absolute number, start included). */
export function formatListNumber(n: number, style: NumberStyle, customFormat = ''): string {
  const core = style.startsWith('lowerAlpha')
    ? toAlpha(n)
    : style.startsWith('upperAlpha')
      ? toAlpha(n).toUpperCase()
      : style.startsWith('lowerRoman')
        ? toRoman(n).toLowerCase()
        : style.startsWith('upperRoman')
          ? toRoman(n)
          : String(n);
  if (customFormat.includes('%1')) return customFormat.replaceAll('%1', core);
  if (style === 'decimalParenBoth') return `(${core})`;
  return style.endsWith('Paren') ? `${core})` : `${core}.`;
}
