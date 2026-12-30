import { allTriangles } from './all-triangles';
import type { CadExportBody, CadExportUnit } from './part-01';

/** Binary STL: 80-byte header, triangle count, float32 facets. */
export function bodiesToStlBinary(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): Uint8Array {
  const triangles = allTriangles(bodies, unit);
  const bytes = new Uint8Array(84 + triangles.length * 50);
  const view = new DataView(bytes.buffer);
  const header = 'Dockflow CAD export';
  for (let i = 0; i < header.length; i++) bytes[i] = header.charCodeAt(i);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((triangle, index) => {
    const offset = 84 + index * 50;
    const values = [...triangle.normal, ...triangle.vertices.flat()];
    values.forEach((value, slot) => {
      view.setFloat32(offset + slot * 4, value, true);
    });
    view.setUint16(offset + 48, 0, true);
  });
  return bytes;
}
