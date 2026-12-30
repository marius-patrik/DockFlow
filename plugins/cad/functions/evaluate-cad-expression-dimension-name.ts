import type { Quantity } from './evaluate-cad-expression';

export function dimensionName(quantity: Quantity): string {
  if (quantity.length === 1 && quantity.angle === 0) return 'length (mm)';
  if (quantity.length === 0 && quantity.angle === 1) return 'angle (deg)';
  if (quantity.length === 0 && quantity.angle === 0) return 'unitless';
  return `mm^${quantity.length}·deg^${quantity.angle}`;
}
