import type { GeometryNodeSocket } from './geometry-node-catalogue';

export const flt = (name: string, def = 0): GeometryNodeSocket => ({
  name,
  type: 'float',
  default: def,
});
