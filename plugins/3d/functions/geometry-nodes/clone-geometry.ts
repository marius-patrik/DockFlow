import type { Vec3 } from '../scene-types';
import type { GeometryValue } from './geometry-node-catalogue';

export function cloneGeometry(g: GeometryValue): GeometryValue {
  return {
    mesh: {
      vertices: g.mesh.vertices.map((v) => [...v] as Vec3),
      faces: g.mesh.faces.map((f) => [...f]),
      ...(g.mesh.shadeSmooth !== undefined ? { shadeSmooth: g.mesh.shadeSmooth } : {}),
      ...(g.mesh.faceMaterialIndices
        ? { faceMaterialIndices: [...g.mesh.faceMaterialIndices] }
        : {}),
    },
    attributes: Object.fromEntries(
      Object.entries(g.attributes).map(([k, a]) => [
        k,
        { ...a, values: a.values.map((v) => (Array.isArray(v) ? ([...v] as Vec3) : v)) },
      ]),
    ),
    instances: g.instances.map((i) => ({
      mesh: i.mesh,
      position: [...i.position] as Vec3,
      rotation: [...i.rotation] as Vec3,
      scale: [...i.scale] as Vec3,
    })),
  };
}
