import { GEOMETRY_NODE_CATALOGUE, type GeometryNodeDefinition } from './geometry-node-catalogue';

export const geometryNodeDefinition = (type: string): GeometryNodeDefinition | undefined =>
  GEOMETRY_NODE_CATALOGUE.find((d) => d.type === type);
