import { splitTopLevel } from './split-top-level';
import type { ShadowLayer } from './types';

const LENGTH = /^(-?\d+(?:\.\d+)?)(px)?$/;

/**
 * Parse a box-shadow value into layers. Returns null for `none`,
 * whole-value `var(--…)` references and anything unrecognised — the
 * editor keeps those on the reference picker / raw text instead of
 * guessing.
 */
export function parseShadow(value: string): ShadowLayer[] | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'none' || trimmed.startsWith('var(')) return null;
  const layers: ShadowLayer[] = [];
  for (const part of splitTopLevel(trimmed)) {
    const tokens = part
      .trim()
      .split(/\s+(?![^()]*\))/)
      .filter(Boolean);
    const layer: ShadowLayer = { inset: false, x: 0, y: 0, blur: 0, spread: 0, color: '' };
    const lengths: number[] = [];
    const colorTokens: string[] = [];
    for (const token of tokens) {
      if (token === 'inset') {
        layer.inset = true;
        continue;
      }
      const length = token.match(LENGTH);
      if (length && colorTokens.length === 0) {
        lengths.push(Number.parseFloat(length[1] ?? ''));
        continue;
      }
      colorTokens.push(token);
    }
    if (lengths.length < 2 || lengths.length > 4) return null;
    layer.x = lengths[0] ?? 0;
    layer.y = lengths[1] ?? 0;
    layer.blur = lengths[2] ?? 0;
    layer.spread = lengths[3] ?? 0;
    layer.color = colorTokens.join(' ');
    layers.push(layer);
  }
  return layers.length > 0 ? layers : null;
}
