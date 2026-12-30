import type { Vec3 } from '../scene-types';
import { cloneGeometry } from './clone-geometry';
import { type GeometryValue, MAX_VERTICES } from './geometry-node-catalogue';
import { transformMesh } from './transform-mesh';

export function realizeGeometry(input: GeometryValue, warnings: string[] = []): GeometryValue {
  const out = cloneGeometry(input);
  out.instances = [];
  for (const instance of input.instances) {
    if (out.mesh.vertices.length + instance.mesh.vertices.length > MAX_VERTICES) {
      warnings.push(`Realize Instances capped at ${MAX_VERTICES} vertices`);
      break;
    }
    const base = out.mesh.vertices.length;
    const baked = transformMesh(
      instance.mesh,
      instance.position,
      instance.rotation,
      instance.scale,
    );
    out.mesh.vertices.push(...baked.vertices);
    for (const face of baked.faces) out.mesh.faces.push(face.map((v) => v + base));
    if (baked.faceMaterialIndices) {
      out.mesh.faceMaterialIndices = [
        ...(out.mesh.faceMaterialIndices ??
          out.mesh.faces.slice(0, -baked.faces.length).map(() => 0)),
        ...baked.faceMaterialIndices,
      ];
    }
    // Point attributes extend with defaults over realized vertices.
    for (const attr of Object.values(out.attributes)) {
      if (attr.domain !== 'point') continue;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      while (attr.values.length < out.mesh.vertices.length) attr.values.push(fallback);
    }
  }
  return out;
}
