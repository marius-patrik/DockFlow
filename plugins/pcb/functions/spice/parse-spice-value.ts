import { SUFFIXES } from './spice-types';

/** Parse a SPICE/engineering value: `10k`, `4.7u`, `100nF`, `5V`, `1meg`. */
export function parseSpiceValue(text: string): number | null {
  const match = text
    .trim()
    .replace(',', '.')
    .match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-zµΩ]*)$/i);
  if (!match) return null;
  const base = Number(match[1]);
  const suffix = (match[2] ?? '').replace(/^(ohm|ohms|Ω|f|h|v|a|s|hz)$/i, '');
  if (!suffix) return base;
  for (const [pattern, factor] of SUFFIXES) {
    if (pattern.test(suffix)) return base * factor;
  }
  return base;
}
