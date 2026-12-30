import type { Vec3 } from '../scene-types';
import type { FieldContext, GeometryValue } from './geometry-node-catalogue';
import { vertexNormals } from './vertex-normals';

export function pointContexts(g: GeometryValue): FieldContext[] {
  const normals = vertexNormals(g.mesh);
  return g.mesh.vertices.map((position, index) => ({
    index,
    position,
    normal: normals[index] as Vec3,
    attributes: g.attributes,
    domain: 'point' as const,
  }));
}
