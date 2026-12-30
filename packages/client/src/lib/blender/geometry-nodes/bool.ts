import type { GeometryNodeSocket } from './geometry-node-catalogue';

export const bool = (name: string, def = false): GeometryNodeSocket => ({
  name,
  type: 'bool',
  default: def,
});
