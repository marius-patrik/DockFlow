import type { Rgba } from '../color/rgba';
import { rgbaToHex } from '../color/rgba-to-hex';
import { contrastRatio } from './contrast-ratio';
import { resolveVarColor } from './resolve-var-color';

/**
 * One-click contrast fix for the theme editor: the smallest blend of
 * the foreground toward black or white (whichever direction can reach
 * the threshold) that meets it against the background, returned as a
 * hex colour the editor writes into the foreground var. Hue is kept
 * as far as the blend allows; an already-passing or unresolvable pair
 * returns null so the editor offers no fix it cannot honour.
 */
export function fixContrast(
  foregroundRaw: string,
  backgroundRaw: string,
  vars: ReadonlyMap<string, string>,
  threshold: number,
): string | null {
  const foreground = resolveVarColor(foregroundRaw, vars);
  const background = resolveVarColor(backgroundRaw, vars);
  if (!foreground || !background || background.a === 0) return null;
  if (contrastRatio(foreground, background) >= threshold) return null;
  const blend = (target: number, amount: number): Rgba => ({
    r: foreground.r + (target - foreground.r) * amount,
    g: foreground.g + (target - foreground.g) * amount,
    b: foreground.b + (target - foreground.b) * amount,
    a: 1,
  });
  let best: { amount: number; colour: Rgba } | null = null;
  for (const target of [0, 255]) {
    if (contrastRatio(blend(target, 1), background) < threshold) continue;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const mid = (low + high) / 2;
      if (contrastRatio(blend(target, mid), background) >= threshold) high = mid;
      else low = mid;
    }
    // Nudge past the boundary so hex rounding still passes.
    const amount = Math.min(1, high + 0.01);
    if (!best || amount < best.amount) best = { amount, colour: blend(target, amount) };
  }
  return best ? rgbaToHex(best.colour) : null;
}
