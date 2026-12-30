import type { GeometryNodeSocket } from './geometry-node-catalogue';

export const str = (name: string, def = ''): GeometryNodeSocket => ({
  name,
  type: 'string',
  default: def,
});
