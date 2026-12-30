import type { Vec3 } from '../scene-types';
import type { GeometryNodeSocket } from './geometry-node-catalogue';

export const vec = (name: string, def: Vec3 = [0, 0, 0]): GeometryNodeSocket => ({
  name,
  type: 'vector',
  default: def,
});
