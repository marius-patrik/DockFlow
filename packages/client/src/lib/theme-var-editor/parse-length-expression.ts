import type { LengthExpression } from './types';

const KEYWORDS = new Set(['none', 'normal', 'auto', 'inherit', 'initial', 'unset', 'revert']);
const NUMBER_UNIT =
  /^(-?\d+(?:\.\d+)?)(px|rem|em|%|vh|vw|svh|svw|ch|ex|pt|pc|cm|mm|in|s|ms|deg|fr)?$/;
const VAR_REF = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/s;
const CALC_MULTIPLIER = /^calc\(\s*var\(\s*(--[\w-]+)\s*\)\s*([*/])\s*(-?[\d.]+)\s*\)$/;

/**
 * Parse the length-expression shapes registry text vars use:
 * number+unit, `var(--…[, fallback])`, `calc(var(--…) * n)`, keyword.
 * Anything else is `raw` and stays on free text.
 */
export function parseLengthExpression(value: string): LengthExpression {
  const trimmed = value.trim();
  if (KEYWORDS.has(trimmed)) return { kind: 'keyword', keyword: trimmed };
  const calc = trimmed.match(CALC_MULTIPLIER);
  if (calc) {
    const operand = Number.parseFloat(calc[3] ?? '');
    if (operand !== 0) {
      return {
        kind: 'calc-var-multiplier',
        name: calc[1] ?? '',
        multiplier: calc[2] === '*' ? operand : 1 / operand,
      };
    }
  }
  const varRef = trimmed.match(VAR_REF);
  if (varRef) {
    return varRef[2]
      ? { kind: 'var', name: varRef[1] ?? '', fallback: varRef[2].trim() }
      : { kind: 'var', name: varRef[1] ?? '' };
  }
  const numberUnit = trimmed.match(NUMBER_UNIT);
  if (numberUnit) {
    return {
      kind: 'number-unit',
      amount: Number.parseFloat(numberUnit[1] ?? ''),
      unit: numberUnit[2] ?? '',
    };
  }
  return { kind: 'raw', raw: trimmed };
}
