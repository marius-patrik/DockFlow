import { type ContrastPair, contrastPairs } from './contrast-pairs';
import { contrastRatio } from './contrast-ratio';
import { resolveVarColor } from './resolve-var-color';

export interface ContrastResult extends ContrastPair {
  /** Measured ratio, rounded to two decimals. */
  ratio: number;
  pass: boolean;
}

/**
 * Measure every declared contrast pair against a resolved var map
 * (name → authored value). Pairs whose colours do not resolve, or whose
 * background is fully transparent, are skipped rather than guessed.
 * Results sort worst-first so warnings lead with the biggest failure.
 */
export function checkContrast(vars: ReadonlyMap<string, string>): ContrastResult[] {
  const results: ContrastResult[] = [];
  for (const pair of contrastPairs(vars.keys())) {
    const foregroundRaw = vars.get(pair.foreground);
    const backgroundRaw = vars.get(pair.background);
    if (foregroundRaw === undefined || backgroundRaw === undefined) continue;
    const foreground = resolveVarColor(foregroundRaw, vars);
    let background = resolveVarColor(backgroundRaw, vars);
    let backgroundName = pair.background;
    // A fully transparent button background is not the surface text sits
    // on; pair derivation cannot know alpha, so fall back to the base
    // var (or --background) here, as the audit always has.
    if (background && background.a === 0 && backgroundName.endsWith('-button-background')) {
      const base = backgroundName.slice(0, -'-button-background'.length);
      backgroundName = vars.has(base) ? base : '--background';
      const fallbackRaw = vars.get(backgroundName);
      background = fallbackRaw === undefined ? null : resolveVarColor(fallbackRaw, vars);
    }
    if (!foreground || !background || background.a === 0) continue;
    // A translucent surface (e.g. a selection tint) is seen composited
    // over the app background, not as its opaque hue — the same
    // measurement the verify audit makes, so the two never disagree.
    if (background.a < 1 && backgroundName !== '--background') {
      const surfaceRaw = vars.get('--background');
      const surface = surfaceRaw === undefined ? null : resolveVarColor(surfaceRaw, vars);
      if (surface) {
        const alpha = background.a;
        background = {
          r: background.r * alpha + surface.r * (1 - alpha),
          g: background.g * alpha + surface.g * (1 - alpha),
          b: background.b * alpha + surface.b * (1 - alpha),
          a: 1,
        };
      }
    }
    const measured = contrastRatio(foreground, background);
    const ratio = Math.round(measured * 100) / 100;
    results.push({ ...pair, background: backgroundName, ratio, pass: measured >= pair.threshold });
  }
  return results.sort((a, b) => a.ratio / a.threshold - b.ratio / b.threshold);
}
