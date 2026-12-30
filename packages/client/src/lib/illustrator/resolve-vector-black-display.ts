import type { Rgba01 } from './appearance';
import type { VectorPreferences } from './workspace';

/**
 * Appearance of Black preference, display half (parity §23). The
 * catalogue default is rich black on screen, which is how the canvas
 * always rendered pure black, so stock display is unchanged.
 * Choosing accurate black shows pure black as 100K alone prints —
 * a dark grey, not true black — in both renderer backends; the
 * document colour itself is never rewritten, and near-blacks and
 * every other colour render as authored. Export black is the
 * separate appearanceOfBlack.export preference.
 */

export type VectorBlackDisplay = 'accurate' | 'rich';

/** 100K-only black as it appears on screen (CMYK 0/0/0/100 → RGB). */
export const ACCURATE_BLACK_DISPLAY = '#231f20';

export function resolveVectorBlackDisplay(prefs: VectorPreferences): VectorBlackDisplay {
  return prefs.appearanceOfBlack.display === 'accurate' ? 'accurate' : 'rich';
}

const PURE_BLACK = /^#(?:000|000000)$/i;

/** Screen colour for an authored colour under the display preference. */
export function displayColorForVectorBlack(color: string, mode: VectorBlackDisplay): string {
  if (mode === 'accurate' && PURE_BLACK.test(color.trim())) return ACCURATE_BLACK_DISPLAY;
  return color;
}

const ACCURATE_BLACK_RGBA: Rgba01 = { r: 0x23 / 255, g: 0x1f / 255, b: 0x20 / 255, a: 1 };

/** Screen RGBA for a sampled colour; alpha is preserved. */
export function displayRgbaForVectorBlack(color: Rgba01, mode: VectorBlackDisplay): Rgba01 {
  if (mode !== 'accurate' || color.a <= 0) return color;
  if (color.r !== 0 || color.g !== 0 || color.b !== 0) return color;
  return { ...ACCURATE_BLACK_RGBA, a: color.a };
}
