import { capMesh } from './cap-mesh';
import type { CadImportedBody, CadImportedMesh } from './import-types';

export function parseObj(text: string): CadImportedMesh {
  const vertices: number[] = [];
  const positions: number[] = [];
  const indices: number[] = [];
  const bodies: CadImportedBody[] = [];
  const warnings: string[] = [];
  let bodyName = 'OBJ body';
  let material: string | undefined;
  let bodyStart = 0;
  const closeBody = () => {
    const count = indices.length / 3 - bodyStart;
    if (count > 0) {
      bodies.push({
        name: bodyName,
        ...(material ? { material } : {}),
        triangleStart: bodyStart,
        triangleCount: count,
      });
    }
    bodyStart = indices.length / 3;
  };
  const vertexAt = (token: string): [number, number, number] => {
    const raw = Number(token.split('/')[0]);
    const count = vertices.length / 3;
    const index = raw < 0 ? count + raw : raw - 1;
    if (index < 0 || index >= count)
      throw new Error(`OBJ import: vertex index ${raw} out of range`);
    return [vertices[index * 3] ?? 0, vertices[index * 3 + 1] ?? 0, vertices[index * 3 + 2] ?? 0];
  };
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('v ')) {
      const parts = trimmed.split(/\s+/).slice(1, 4).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) vertices.push(...parts);
    } else if (trimmed.startsWith('o ') || trimmed.startsWith('g ')) {
      closeBody();
      bodyName = trimmed.slice(2).trim() || bodyName;
    } else if (trimmed.startsWith('usemtl ')) {
      material = trimmed.slice(7).trim() || undefined;
    } else if (trimmed.startsWith('f ')) {
      const corners = trimmed.split(/\s+/).slice(1).filter(Boolean);
      if (corners.length < 3) continue;
      const points = corners.map(vertexAt);
      for (let fan = 1; fan + 1 < points.length; fan++) {
        const base = positions.length / 3;
        for (const point of [points[0], points[fan], points[fan + 1]]) {
          if (point) positions.push(point[0], point[1], point[2]);
        }
        indices.push(base, base + 1, base + 2);
      }
    }
  }
  closeBody();
  if (indices.length === 0) throw new Error('OBJ import: no faces found');
  if (bodies.length === 0) {
    bodies.push({ name: bodyName, triangleStart: 0, triangleCount: indices.length / 3 });
  }
  return capMesh({ positions, indices, bodies, warnings });
}
