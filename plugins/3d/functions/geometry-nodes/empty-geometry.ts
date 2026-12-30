import type { GeometryValue } from './geometry-node-catalogue';

export const emptyGeometry = (): GeometryValue => ({
  mesh: { vertices: [], faces: [] },
  attributes: {},
  instances: [],
});
