import { BUILTIN_ADJUSTMENT_DEFAULTS } from './builtin-adjustment-defaults';

/** Numeric parameter ranges clamped on save/load, by parameter name. */
const RANGES: Record<string, [number, number]> = {
  shadowAmount: [0, 1],
  highlightAmount: [0, 1],
  shadowTone: [0, 100],
  highlightTone: [0, 100],
  shadowRadius: [0, 250],
  highlightRadius: [0, 250],
  colourCorrection: [-100, 100],
  midtoneContrast: [-100, 100],
  blackClip: [0, 1],
  whiteClip: [0, 1],
  hdrRadius: [0, 250],
  hdrStrength: [0, 100],
  hdrDetail: [0, 100],
  hdrShadow: [-100, 100],
  hdrHighlight: [-100, 100],
  vibrance: [-100, 100],
  saturation: [-100, 100],
  exposure: [-5, 5],
  gamma: [0.2, 3],
};

const HDR_METHODS = new Set([
  'exposure-gamma',
  'highlight-compression',
  'equalize-histogram',
  'local-adaptation',
  'curve',
]);

/**
 * Normalise saved per-account adjustment defaults (Save Defaults):
 * unknown shapes drop, known numeric parameters clamp to their
 * control ranges, curve points validate, and the result merges
 * over the built-in defaults so a partial save never loses the
 * parameters it did not mention. Corrupt stored state therefore
 * degrades to built-ins, never to a broken adjustment layer.
 */
export function normalizeAdjustmentDefaults(
  value: unknown,
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [type, params] of Object.entries(BUILTIN_ADJUSTMENT_DEFAULTS))
    out[type] = { ...params };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [type, params] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[a-z][a-z-]{0,39}$/.test(type)) continue;
    if (!params || typeof params !== 'object' || Array.isArray(params)) continue;
    const clean: Record<string, unknown> = { ...(out[type] ?? {}) };
    for (const [key, raw] of Object.entries(params as Record<string, unknown>)) {
      if (!/^[a-zA-Z][a-zA-Z0-9]{0,39}$/.test(key)) continue;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        const range = RANGES[key];
        clean[key] = range ? Math.min(range[1], Math.max(range[0], raw)) : raw;
      } else if (typeof raw === 'boolean') clean[key] = raw;
      else if (typeof raw === 'string' && raw.length <= 64) {
        if (key !== 'hdrMethod' || HDR_METHODS.has(raw)) clean[key] = raw;
      } else if (
        key === 'curvePoints' &&
        Array.isArray(raw) &&
        raw.length >= 2 &&
        raw.length <= 32 &&
        raw.every(
          (point) =>
            point &&
            typeof point === 'object' &&
            Number.isFinite((point as { x?: unknown }).x) &&
            Number.isFinite((point as { y?: unknown }).y),
        )
      ) {
        clean[key] = (raw as { x: number; y: number }[])
          .map((point) => ({
            x: Math.min(255, Math.max(0, point.x)),
            y: Math.min(510, Math.max(-255, point.y)),
          }))
          .sort((a, b) => a.x - b.x);
      } else if (
        Array.isArray(raw) &&
        raw.length <= 64 &&
        raw.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
      ) {
        clean[key] = [...raw];
      }
    }
    out[type] = clean;
  }
  return out;
}
