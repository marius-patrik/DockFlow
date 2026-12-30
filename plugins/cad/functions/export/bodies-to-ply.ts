import { hexToRgb01 } from './hex-to-rgb01';
import type { CadExportBody, CadExportUnit } from './part-01';
import { transformedPositions } from './transformed-positions';

/** ASCII PLY with per-vertex colours, bodies merged with offsets. */
export function bodiesToPly(bodies: CadExportBody[], unit: CadExportUnit = 'mm'): string {
  const vertexLines: string[] = [];
  const faceLines: string[] = [];
  let offset = 0;
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    const [r, g, b] = hexToRgb01(body.color).map((channel) => Math.round(channel * 255));
    for (let i = 0; i < positions.length; i += 3) {
      vertexLines.push(`${positions[i]} ${positions[i + 1]} ${positions[i + 2]} ${r} ${g} ${b}`);
    }
    for (let i = 0; i < body.indices.length; i += 3) {
      faceLines.push(
        `3 ${(body.indices[i] ?? 0) + offset} ${(body.indices[i + 1] ?? 0) + offset} ${(body.indices[i + 2] ?? 0) + offset}`,
      );
    }
    offset += positions.length / 3;
  }
  return [
    'ply',
    'format ascii 1.0',
    'comment Dockflow CAD export',
    `element vertex ${vertexLines.length}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    `element face ${faceLines.length}`,
    'property list uchar int vertex_indices',
    'end_header',
    ...vertexLines,
    ...faceLines,
    '',
  ].join('\n');
}
