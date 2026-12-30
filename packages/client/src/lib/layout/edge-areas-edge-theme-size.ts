import { computedThemeVar } from '@/lib/computed-theme-var';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';

/** Region geometry theme vars (§B), read live so profiles pin bounds
 * and defaults as data; constants above are the stock fallbacks. */
export function edgeThemeSize(name: string, fallback: number, min: number, max: number): number {
  return typeof document === 'undefined'
    ? fallback
    : parseThemeVarNumber(computedThemeVar(name), fallback, min, max);
}
