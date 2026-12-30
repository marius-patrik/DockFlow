import {
  type Cmyk,
  hexToCmyk,
} from './colour';
import type { VectorPreferences } from './workspace';
/**
 * Appearance of Black preference, export half (parity §23). The
 * catalogue default is accurate black on export, which is exactly
 * what CMYK export emitted before this wiring, so stock output is
 * unchanged. Choosing rich black remaps pure 100K black — and only
 * pure black — to the rich build 60/40/40/100 on CMYK export;
 * near-blacks and every other colour keep their own conversion.
 * Display black stays catalogue-only for now.
 */

export type VectorBlackExport = 'accurate' | 'rich';

/** Rich-black CMYK build (percent), matching richBlack() in preferences. */
export const RICH_BLACK_CMYK: Cmyk = { c: 60, m: 40, y: 40, k: 100 };

export function resolveVectorBlackExport(prefs: VectorPreferences): VectorBlackExport {
  return prefs.appearanceOfBlack.export === 'rich' ? 'rich' : 'accurate';
}

const PURE_BLACK = /^#(?:000|000000)$/i;

/** CMYK values a colour exports as under the black preference. */
export function cmykForVectorExport(color: string, blackExport: VectorBlackExport): Cmyk {
  if (blackExport === 'rich' && PURE_BLACK.test(color.trim())) return { ...RICH_BLACK_CMYK };
  return hexToCmyk(color);
}
