import type { BlenderMesh, Vec3 } from '../scene-types';
import type { GeometryValue } from './geometry-node-catalogue';

export const geometryFromMesh = (mesh: BlenderMesh): GeometryValue => ({
  mesh: {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    ...(mesh.faceMaterialIndices ? { faceMaterialIndices: [...mesh.faceMaterialIndices] } : {}),
  },
  attributes: {},
  instances: [],
});
