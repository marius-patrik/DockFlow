import { capMesh } from './cap-mesh';
import { type CadImportedMesh, PLY_TYPES } from './import-types';

export function parsePly(bytes: Uint8Array): CadImportedMesh {
  const headerEndMarker = new TextEncoder().encode('end_header');
  let headerEnd = -1;
  for (let i = 0; i + headerEndMarker.length < bytes.length && i < 65536; i++) {
    if (headerEndMarker.every((byte, j) => bytes[i + j] === byte)) {
      headerEnd = i + headerEndMarker.length;
      break;
    }
  }
  if (headerEnd < 0) throw new Error('PLY import: missing end_header');
  while (headerEnd < bytes.length && (bytes[headerEnd] === 10 || bytes[headerEnd] === 13))
    headerEnd++;
  const header = new TextDecoder().decode(bytes.subarray(0, headerEnd));
  const format = /format\s+(\S+)/.exec(header)?.[1] ?? 'ascii';
  interface PlyElement {
    name: string;
    count: number;
    properties: Array<{ name: string; type: string; listCount?: string; listType?: string }>;
  }
  const elements: PlyElement[] = [];
  for (const line of header.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'element' && parts[1] && parts[2]) {
      elements.push({ name: parts[1], count: Number(parts[2]), properties: [] });
    } else if (parts[0] === 'property' && elements.length > 0) {
      const element = elements[elements.length - 1];
      if (!element) continue;
      if (parts[1] === 'list' && parts[2] && parts[3] && parts[4]) {
        element.properties.push({
          name: parts[4],
          type: 'list',
          listCount: parts[2],
          listType: parts[3],
        });
      } else if (parts[1] && parts[2]) {
        element.properties.push({ name: parts[2], type: parts[1] });
      }
    }
  }
  const vertexElement = elements.find((element) => element.name === 'vertex');
  const faceElement = elements.find((element) => element.name === 'face');
  if (!vertexElement || !faceElement) throw new Error('PLY import: needs vertex and face elements');
  const positions: number[] = [];
  const indices: number[] = [];
  const warnings: string[] = [];
  const hasColour = vertexElement.properties.some((property) => property.name === 'red');
  if (format === 'ascii') {
    const lines = new TextDecoder().decode(bytes.subarray(headerEnd)).trim().split(/\r?\n/);
    let cursor = 0;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++, cursor++) {
        const values = (lines[cursor] ?? '').trim().split(/\s+/).map(Number);
        if (element === vertexElement) {
          const at = (name: string) => {
            const index = element.properties.findIndex((property) => property.name === name);
            return index >= 0 ? (values[index] ?? 0) : 0;
          };
          positions.push(at('x'), at('y'), at('z'));
        } else if (element === faceElement) {
          const count = values[0] ?? 0;
          const corners = values.slice(1, 1 + count);
          for (let fan = 1; fan + 1 < corners.length; fan++) {
            indices.push(corners[0] ?? 0, corners[fan] ?? 0, corners[fan + 1] ?? 0);
          }
        }
      }
    }
  } else {
    const littleEndian = format.includes('little');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = headerEnd;
    for (const element of elements) {
      for (let row = 0; row < element.count; row++) {
        const values = new Map<string, number>();
        let list: number[] = [];
        for (const property of element.properties) {
          if (property.type === 'list') {
            const countType = PLY_TYPES[property.listCount ?? 'uchar'];
            const itemType = PLY_TYPES[property.listType ?? 'int'];
            if (!countType || !itemType) throw new Error('PLY import: unknown list type');
            const count = countType.read(view, offset, littleEndian);
            offset += countType.size;
            list = [];
            for (let i = 0; i < count; i++) {
              list.push(itemType.read(view, offset, littleEndian));
              offset += itemType.size;
            }
          } else {
            const type = PLY_TYPES[property.type];
            if (!type) throw new Error(`PLY import: unknown property type ${property.type}`);
            values.set(property.name, type.read(view, offset, littleEndian));
            offset += type.size;
          }
        }
        if (element === vertexElement) {
          positions.push(values.get('x') ?? 0, values.get('y') ?? 0, values.get('z') ?? 0);
        } else if (element === faceElement) {
          for (let fan = 1; fan + 1 < list.length; fan++) {
            indices.push(list[0] ?? 0, list[fan] ?? 0, list[fan + 1] ?? 0);
          }
        }
      }
    }
  }
  if (indices.length === 0) throw new Error('PLY import: no faces found');
  if (hasColour)
    warnings.push('Vertex colours read; body colour uses the first material colour slot.');
  return capMesh({
    positions,
    indices,
    bodies: [{ name: 'PLY scan body', triangleStart: 0, triangleCount: indices.length / 3 }],
    warnings,
  });
}
