import type { SimplifyOptions } from './path-operations';

export const defaultSimplifyOptions = (): SimplifyOptions => ({
  curvePrecision: 50,
  angleThreshold: 0,
  straightLines: false,
  auto: false,
});
