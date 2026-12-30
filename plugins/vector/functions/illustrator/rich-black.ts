import type { VectorPreferences } from './workspace';

/** Rich vs accurate black as CMYK percentages. */
export function richBlack(
  prefs: VectorPreferences,
  mode: 'display' | 'export',
): { c: number; m: number; y: number; k: number } {
  return prefs.appearanceOfBlack[mode] === 'rich'
    ? { c: 60, m: 40, y: 40, k: 100 }
    : { c: 0, m: 0, y: 0, k: 100 };
}
