import { hexToRgb01 } from './hex-to-rgb01';
import { materialKey } from './material-key';
import type { CadExportBody, CadExportUnit } from './part-01';
import { transformedPositions } from './transformed-positions';
import { vertexNormals } from './vertex-normals';

/** OBJ + MTL pair; one object + material per body. */
export function bodiesToObj(
  bodies: CadExportBody[],
  unit: CadExportUnit = 'mm',
  mtlFileName = 'model.mtl',
): { obj: string; mtl: string } {
  const objLines = ['# Dockflow CAD export', `mtllib ${mtlFileName}`];
  const mtlLines = ['# Dockflow CAD materials'];
  const seenMaterials = new Set<string>();
  let vertexOffset = 0;
  for (const body of bodies) {
    const positions = transformedPositions(body, unit);
    const normals = vertexNormals(positions, body.indices);
    const key = materialKey(body);
    objLines.push(`o ${body.name.replace(/\s+/g, '_')}`, `usemtl ${key}`);
    for (let i = 0; i < positions.length; i += 3) {
      objLines.push(`v ${positions[i]} ${positions[i + 1]} ${positions[i + 2]}`);
    }
    for (let i = 0; i < normals.length; i += 3) {
      objLines.push(`vn ${normals[i]} ${normals[i + 1]} ${normals[i + 2]}`);
    }
    for (let i = 0; i < body.indices.length; i += 3) {
      const face = [body.indices[i] ?? 0, body.indices[i + 1] ?? 0, body.indices[i + 2] ?? 0]
        .map((index) => `${index + 1 + vertexOffset}//${index + 1 + vertexOffset}`)
        .join(' ');
      objLines.push(`f ${face}`);
    }
    vertexOffset += positions.length / 3;
    if (!seenMaterials.has(key)) {
      seenMaterials.add(key);
      const [r, g, b] = hexToRgb01(body.color);
      mtlLines.push(
        `newmtl ${key}`,
        `Kd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`,
        `Ks ${(body.metalness * 0.5).toFixed(4)} ${(body.metalness * 0.5).toFixed(4)} ${(body.metalness * 0.5).toFixed(4)}`,
        `Ns ${Math.round((1 - body.roughness) * 900)}`,
        `d ${body.opacity}`,
        'illum 2',
        '',
      );
    }
  }
  return { obj: `${objLines.join('\n')}\n`, mtl: `${mtlLines.join('\n')}\n` };
}
