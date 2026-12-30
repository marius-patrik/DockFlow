import { capMesh } from './cap-mesh';
import type { CadImportedMesh } from './import-types';

export function parseStl(bytes: Uint8Array, name = 'STL body'): CadImportedMesh {
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 512));
  const positions: number[] = [];
  const indices: number[] = [];
  const pushTriangle = (points: Array<[number, number, number]>) => {
    const base = positions.length / 3;
    for (const point of points) positions.push(point[0], point[1], point[2]);
    indices.push(base, base + 1, base + 2);
  };
  const binaryCount =
    bytes.length >= 84
      ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true)
      : 0;
  if (84 + binaryCount * 50 === bytes.length && binaryCount > 0) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let triangle = 0; triangle < binaryCount; triangle++) {
      const offset = 84 + triangle * 50 + 12;
      const points: Array<[number, number, number]> = [];
      for (let corner = 0; corner < 3; corner++) {
        points.push([
          view.getFloat32(offset + corner * 12, true),
          view.getFloat32(offset + corner * 12 + 4, true),
          view.getFloat32(offset + corner * 12 + 8, true),
        ]);
      }
      pushTriangle(points);
    }
  } else if (/^\s*solid/.test(head)) {
    const text = new TextDecoder().decode(bytes);
    const vertexPattern = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
    let pending: Array<[number, number, number]> = [];
    for (const match of text.matchAll(vertexPattern)) {
      pending.push([Number(match[1]), Number(match[2]), Number(match[3])]);
      if (pending.length === 3) {
        pushTriangle(pending);
        pending = [];
      }
    }
  }
  if (indices.length === 0) throw new Error('STL import: no triangles found');
  return capMesh({
    positions,
    indices,
    bodies: [{ name, triangleStart: 0, triangleCount: indices.length / 3 }],
    warnings: [],
  });
}
