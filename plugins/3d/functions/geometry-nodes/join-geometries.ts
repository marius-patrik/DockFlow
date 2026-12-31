import type { Vec3 } from '../scene-types';
import { cloneGeometry } from './clone-geometry';
import { type GeometryValue, MAX_VERTICES } from './geometry-node-catalogue';

export function joinGeometries(
  a: GeometryValue,
  b: GeometryValue,
  warnings: string[],
): GeometryValue {
  const out = cloneGeometry(a);
  const base = out.mesh.vertices.length;
  if (base + b.mesh.vertices.length > MAX_VERTICES)
    warnings.push(`Join Geometry capped at ${MAX_VERTICES} vertices`);
  const verts = b.mesh.vertices.slice(0, Math.max(0, MAX_VERTICES - base));
  out.mesh.vertices.push(...verts.map((v) => [...v] as Vec3));
  for (const face of b.mesh.faces) {
    if (face.every((v) => v < verts.length)) out.mesh.faces.push(face.map((v) => v + base));
  }
  for (const [name, attr] of Object.entries(b.attributes)) {
    const existing = out.attributes[name];
    if (existing && existing.domain === attr.domain && existing.type === attr.type) {
      existing.values.push(...attr.values);
    } else if (!existing) {
      const pad =
        attr.domain === 'point'
          ? base
          : attr.domain === 'face'
            ? a.mesh.faces.length
            : a.instances.length;
      const fallback =
        attr.type === 'vector' || attr.type === 'color'
          ? ([0, 0, 0] as Vec3)
          : attr.type === 'bool'
            ? false
            : 0;
      out.attributes[name] = {
        ...attr,
        values: [...Array.from({ length: pad }, () => fallback), ...attr.values],
      };
    }
  }
  out.instances.push(...cloneGeometry(b).instances);
  return out;
}
