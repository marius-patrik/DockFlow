import { defaultSimplifyOptions } from './default-simplify-options';
import type { SimplifyOptions } from './path-operations';

export function normalizeSimplifyOptions(input: unknown): SimplifyOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultSimplifyOptions();
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    curvePrecision: clamp(raw.curvePrecision, 0, 100, defaults.curvePrecision),
    angleThreshold: clamp(raw.angleThreshold, 0, 180, defaults.angleThreshold),
    straightLines: raw.straightLines === true,
    auto: raw.auto === true,
  };
}
