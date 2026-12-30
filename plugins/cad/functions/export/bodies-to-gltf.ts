import { base64Encode } from './base64-encode';
import { hexToRgb01 } from './hex-to-rgb01';
import type { CadExportBody, CadExportUnit } from './part-01';
import { srgbToLinear } from './srgb-to-linear';
import { transformedPositions } from './transformed-positions';
import { vertexNormals } from './vertex-normals';

/** glTF 2.0 JSON with one embedded buffer; Y-up, PBR materials. */
export function bodiesToGltf(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const chunks: Uint8Array[] = [];
  const bufferViews: Array<Record<string, number>> = [];
  const accessors: Array<Record<string, unknown>> = [];
  const meshes: Array<Record<string, unknown>> = [];
  const materials: Array<Record<string, unknown>> = [];
  const nodes: Array<Record<string, unknown>> = [];
  let byteOffset = 0;
  const pushBuffer = (bytes: Uint8Array, target: number): number => {
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
    padded.set(bytes);
    chunks.push(padded);
    bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length, target });
    byteOffset += padded.length;
    return bufferViews.length - 1;
  };
  bodies.forEach((body, bodyIndex) => {
    const positions = transformedPositions(body, unit, true);
    const normals = vertexNormals(positions, body.indices);
    const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
    const normalBytes = new Uint8Array(new Float32Array(normals).buffer);
    const indexBytes = new Uint8Array(new Uint32Array(body.indices).buffer);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] ?? 0, positions[i + axis] ?? 0);
        max[axis] = Math.max(max[axis] ?? 0, positions[i + axis] ?? 0);
      }
    }
    const positionAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(positionBytes, 34962),
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    const normalAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(normalBytes, 34962),
      componentType: 5126,
      count: normals.length / 3,
      type: 'VEC3',
    });
    const indexAccessor = accessors.length;
    accessors.push({
      bufferView: pushBuffer(indexBytes, 34963),
      componentType: 5125,
      count: body.indices.length,
      type: 'SCALAR',
    });
    const [r, g, b] = hexToRgb01(body.color).map(srgbToLinear);
    materials.push({
      name: body.materialName ?? body.name,
      pbrMetallicRoughness: {
        baseColorFactor: [r, g, b, body.opacity],
        metallicFactor: body.metalness,
        roughnessFactor: body.roughness,
      },
      ...(body.opacity < 1 ? { alphaMode: 'BLEND' } : {}),
    });
    meshes.push({
      name: body.name,
      primitives: [
        {
          attributes: { POSITION: positionAccessor, NORMAL: normalAccessor },
          indices: indexAccessor,
          material: bodyIndex,
        },
      ],
    });
    nodes.push({ name: body.name, mesh: bodyIndex });
  });
  const buffer = new Uint8Array(byteOffset);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.stringify(
    {
      asset: { version: '2.0', generator: 'Dockflow CAD' },
      scene: 0,
      scenes: [{ nodes: nodes.map((_, index) => index) }],
      nodes,
      meshes,
      materials,
      accessors,
      bufferViews,
      buffers: [
        {
          byteLength: buffer.length,
          uri: `data:application/octet-stream;base64,${base64Encode(buffer)}`,
        },
      ],
    },
    null,
    2,
  );
}
