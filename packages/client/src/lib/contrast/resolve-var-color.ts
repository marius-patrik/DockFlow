import { parseCssColor } from '../color/parse-css-color';
import type { Rgba } from '../color/rgba';

/**
 * Resolve a theme-var colour value to RGBA against a var map: plain CSS
 * colours (hex/rgb/oklch/lab/… via parseCssColor), `var(--x[, fallback])`
 * chains, and `color-mix(in oklch, <colour> <p>%, transparent|<colour>)`.
 * Two-colour mixes blend in sRGB space — an approximation of the oklch
 * mix, close enough for a contrast warning. Returns null when the value
 * cannot be resolved (unknown var, unsupported syntax, cycle).
 */
export function resolveVarColor(
  raw: string,
  vars: ReadonlyMap<string, string>,
  depth = 0,
): Rgba | null {
  if (depth > 8) return null;
  const text = raw.trim();
  const varMatch = text.match(/^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i);
  if (varMatch) {
    const target = varMatch[1] ? vars.get(varMatch[1]) : undefined;
    if (target !== undefined) return resolveVarColor(target, vars, depth + 1);
    return varMatch[2] ? resolveVarColor(varMatch[2], vars, depth + 1) : null;
  }
  const mix = text.match(
    /^color-mix\(\s*in\s+[\w-]+\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)(?:\s+([\d.]+)%)?\s*\)$/i,
  );
  if (mix) {
    if (!mix[1] || !mix[2] || !mix[3]) return null;
    const first = resolveVarColor(mix[1], vars, depth + 1);
    const second = resolveVarColor(mix[3], vars, depth + 1);
    if (!first || !second) return null;
    const firstPct = Number.parseFloat(mix[2] ?? '');
    const secondPct = mix[4] ? Number.parseFloat(mix[4]) : 100 - firstPct;
    const total = firstPct + secondPct;
    if (total <= 0) return null;
    const weight = firstPct / total;
    // Premultiplied blend, matching CSS color-mix alpha handling; the
    // result alpha also scales by total/100 when percentages sum < 100.
    const alpha = (first.a * weight + second.a * (1 - weight)) * Math.min(1, total / 100);
    const blend = (a: number, b: number, aAlpha: number, bAlpha: number) =>
      alpha > 0
        ? (a * aAlpha * weight + b * bAlpha * (1 - weight)) / (alpha / Math.min(1, total / 100))
        : 0;
    return {
      r: blend(first.r, second.r, first.a, second.a),
      g: blend(first.g, second.g, first.a, second.a),
      b: blend(first.b, second.b, first.a, second.a),
      a: alpha,
    };
  }
  return parseCssColor(text);
}
