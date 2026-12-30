import type { GeometryValue, SocketValue } from './geometry-node-catalogue';

export const isGeometry = (v: SocketValue | undefined): v is GeometryValue =>
  typeof v === 'object' && v !== null && 'mesh' in v && 'instances' in v;
