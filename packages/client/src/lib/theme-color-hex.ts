import { normalizeCssColor } from '@/lib/color/normalize-css-color';
import { computedThemeVar } from './computed-theme-var';

/**
 * Theme variable as #rrggbb[aa] for canvas consumers (Monaco, xterm,
 * Mermaid) that reject short hex / oklch / rgba. Resolves var() chains,
 * expands #rgb/#rgba, converts oklch/rgba, falls back safely.
 */
export function themeColorHex(name: string, fallback: string): string {
  let value = computedThemeVar(name);
  for (let depth = 0; depth < 5; depth++) {
    const ref = value.match(/^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/);
    if (!ref) break;
    value = computedThemeVar(ref[1] ?? '');
  }
  return normalizeCssColor(value, fallback);
}
