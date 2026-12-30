import type { AdditiveShape, Vec3 } from './additive-catalogue';
import { heightfieldModel } from './heightfield-model';

/** Triangulated part mesh (box/cylinder/sphere/heightfield) for 3MF. */
export function shapeMesh(shape: AdditiveShape): {
  vertices: Vec3[];
  triangles: Array<[number, number, number]>;
} {
  const [sx, sy, sz] = shape.sizeMm;
  const vertices: Vec3[] = [];
  const triangles: Array<[number, number, number]> = [];
  const addQuad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    const base = vertices.length;
    vertices.push(a, b, c, d);
    triangles.push([base, base + 1, base + 2], [base, base + 2, base + 3]);
  };
  if (shape.kind === 'box') {
    addQuad([0, 0, sz], [sx, 0, sz], [sx, sy, sz], [0, sy, sz]);
    addQuad([0, sy, 0], [sx, sy, 0], [sx, 0, 0], [0, 0, 0]);
    addQuad([sx, 0, 0], [sx, sy, 0], [sx, sy, sz], [sx, 0, sz]);
    addQuad([0, sy, 0], [0, 0, 0], [0, 0, sz], [0, sy, sz]);
    addQuad([sx, sy, 0], [0, sy, 0], [0, sy, sz], [sx, sy, sz]);
    addQuad([0, 0, 0], [sx, 0, 0], [sx, 0, sz], [0, 0, sz]);
    return { vertices, triangles };
  }
  if (shape.kind === 'cylinder' || shape.kind === 'sphere') {
    const segments = 48;
    const rings = shape.kind === 'sphere' ? 24 : 1;
    const ringPoints: Vec3[][] = [];
    for (let j = 0; j <= rings; j++) {
      const ring: Vec3[] = [];
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        if (shape.kind === 'cylinder')
          ring.push([
            sx / 2 + Math.cos(a) * (sx / 2),
            sy / 2 + Math.sin(a) * (sy / 2),
            (j / rings) * sz,
          ]);
        else {
          const phi = (j / rings) * Math.PI;
          ring.push([
            sx / 2 + Math.sin(phi) * Math.cos(a) * (sx / 2),
            sy / 2 + Math.sin(phi) * Math.sin(a) * (sy / 2),
            sz / 2 + Math.cos(phi) * (sz / 2),
          ]);
        }
      }
      ringPoints.push(ring);
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        addQuad(
          ringPoints[j]![i]!,
          ringPoints[j]![next]!,
          ringPoints[j + 1]![next]!,
          ringPoints[j + 1]![i]!,
        );
      }
    if (shape.kind === 'cylinder') {
      const topCentre = vertices.length;
      vertices.push([sx / 2, sy / 2, sz], [sx / 2, sy / 2, 0]);
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        const a = vertices.length;
        vertices.push(
          ringPoints[1]![i]!,
          ringPoints[1]![next]!,
          ringPoints[0]![next]!,
          ringPoints[0]![i]!,
        );
        triangles.push([topCentre, a + 1, a], [topCentre + 1, a + 2, a + 3]);
      }
    }
    return { vertices, triangles };
  }
  const model = heightfieldModel(shape);
  const steps = 32;
  const grid: Vec3[][] = [];
  for (let j = 0; j <= steps; j++) {
    const row: Vec3[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * sx;
      const y = (j / steps) * sy;
      row.push([x, y, model.height(x, y)]);
    }
    grid.push(row);
  }
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++)
      addQuad(grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!);
  addQuad([0, sy, 0], [sx, sy, 0], [sx, 0, 0], [0, 0, 0]);
  return { vertices, triangles };
}
