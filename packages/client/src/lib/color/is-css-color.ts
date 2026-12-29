import { parseCssColor } from './parse-css-color';

/** System colour keywords the browser resolves (CSS Color 4). */
const SYSTEM_COLORS: ReadonlySet<string> = new Set([
  'accentcolor',
  'accentcolortext',
  'activetext',
  'buttonborder',
  'buttonface',
  'buttontext',
  'canvas',
  'canvastext',
  'field',
  'fieldtext',
  'graytext',
  'highlight',
  'highlighttext',
  'linktext',
  'mark',
  'marktext',
  'selecteditem',
  'selecteditemtext',
  'visitedtext',
  'currentcolor',
]);

/**
 * True when a value is a usable CSS colour: anything `parseCssColor`
 * resolves (hex, rgb/hsl, oklch/oklab/lab/lch, color(), named colours,
 * color-mix), plus expressions only the browser can resolve — var()
 * chains, color-mix/relative colour built on var(), and system colour
 * keywords. This is the one validator for colour settings/theme values.
 */
export function isCssColor(value: string): boolean {
  const text = value.trim().toLowerCase();
  if (!text) return false;
  if (parseCssColor(text)) return true;
  if (SYSTEM_COLORS.has(text)) return true;
  if (/^var\(--[a-z0-9-_]+(?:\s*,.*)?\)$/s.test(text)) return true;
  if (text.includes('var(') && /^(color-mix|oklch|oklab|lab|lch|rgb|hsl|color)\(/.test(text)) {
    return text.endsWith(')');
  }
  // Relative colour syntax: oklch(from <colour> l c h [/ alpha]).
  if (/^(oklch|oklab|lab|lch|rgb|hsl)\(from\s+.+\)$/s.test(text)) return true;
  return false;
}
