import { faceCentroid } from '../face-centroid';
import { faceNormal } from '../face-normal';
import type { FieldContext, GeometryValue } from './geometry-node-catalogue';

export function faceContexts(g: GeometryValue): FieldContext[] {
  return g.mesh.faces.map((face, index) => ({
    index,
    position: faceCentroid(g.mesh, face),
    normal: faceNormal(g.mesh, face),
    attributes: g.attributes,
    domain: 'face' as const,
  }));
}
