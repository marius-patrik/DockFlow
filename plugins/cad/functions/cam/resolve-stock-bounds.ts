import type { CadCamBounds, CadCamSetup } from '../../cad-types';
import { clamp } from './clamp';

export function resolveStockBounds(
  setup: CadCamSetup,
  modelBounds: CadCamBounds | null,
): CadCamBounds {
  const { stock } = setup;
  if (stock.kind === 'from-body' && modelBounds) {
    const [ox, oy, oz] = stock.offsetMm;
    return {
      min: [modelBounds.min[0] - ox, modelBounds.min[1] - oy, modelBounds.min[2]],
      max: [modelBounds.max[0] + ox, modelBounds.max[1] + oy, modelBounds.max[2] + oz],
    };
  }
  const origin = stock.originMm ?? [0, 0, 0];
  const size = stock.sizeMm.map((v) => clamp(v, 0.1, 10000)) as [number, number, number];
  return {
    min: [...origin] as [number, number, number],
    max: [origin[0] + size[0], origin[1] + size[1], origin[2] + size[2]],
  };
}
