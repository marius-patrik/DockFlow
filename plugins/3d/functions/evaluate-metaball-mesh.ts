import { MAX_GRID_POINTS } from './evaluate-metaball';
import { dot } from './evaluate-metaball-dot';
import { normalisedDistance } from './evaluate-metaball-normalised-distance';
import { rotationRows } from './evaluate-metaball-rotation-rows';
import { sub } from './evaluate-metaball-sub';
import { metaballBounds } from './metaball-bounds';
import type { BlenderMesh, BlenderMetaball, BlenderMetaballElement, Vec3 } from './scene-types';

/** Polygonise the threshold isosurface. `cellSize` is the requested
 * grid step; it is raised when the grid would exceed the point cap,
 * and the effective step is reported by metaballStatistics. */
export function evaluateMetaballMesh(
  metaball: BlenderMetaball,
  cellSize: number = metaball.resolution,
  elements: BlenderMetaballElement[] = metaball.elements,
): BlenderMesh | null {
  if (elements.length === 0) return null;
  const { min, max } = metaballBounds(elements);
  let step = Math.max(cellSize, 1e-4);
  const dims = (): Vec3 =>
    [0, 1, 2].map((axis) =>
      Math.max(2, Math.ceil(((max[axis] as number) - (min[axis] as number)) / step) + 1),
    ) as Vec3;
  let [nx, ny, nz] = dims();
  while (nx * ny * nz > MAX_GRID_POINTS) {
    step *= 1.25;
    [nx, ny, nz] = dims();
  }
  const threshold = metaball.threshold;
  // Prepared elements: inverse-rotation rows computed once, not per
  // grid point (the field is sampled up to ~1M times).
  const prepared = elements.map((element) => ({
    element,
    rows:
      element.rotation[0] === 0 && element.rotation[1] === 0 && element.rotation[2] === 0
        ? null
        : rotationRows(element.rotation),
  }));
  const fieldAt = (point: Vec3): number => {
    let total = 0;
    for (const { element, rows } of prepared) {
      const centred = sub(point, element.co);
      const local: Vec3 = rows
        ? [
            rows[0][0] * centred[0] + rows[1][0] * centred[1] + rows[2][0] * centred[2],
            rows[0][1] * centred[0] + rows[1][1] * centred[1] + rows[2][1] * centred[2],
            rows[0][2] * centred[0] + rows[1][2] * centred[1] + rows[2][2] * centred[2],
          ]
        : centred;
      const q = normalisedDistance(element, local);
      if (q < 1) {
        const value = (1 - q * q) ** Math.max(element.stiffness, 0.01);
        total += element.negative ? -value : value;
      }
    }
    return total;
  };
  const values = new Float32Array(nx * ny * nz);
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        values[index(i, j, k)] = fieldAt([min[0] + i * step, min[1] + j * step, min[2] + k * step]);
      }
    }
  }

  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const edgeVertex = new Map<string, number>();
  const pointAt = (i: number, j: number, k: number): Vec3 => [
    min[0] + i * step,
    min[1] + j * step,
    min[2] + k * step,
  ];
  // Welded isosurface vertex on the grid edge between two corners.
  const crossing = (a: [number, number, number], b: [number, number, number]): number => {
    const keyA = index(...a);
    const keyB = index(...b);
    const key = keyA < keyB ? `${keyA}:${keyB}` : `${keyB}:${keyA}`;
    const existing = edgeVertex.get(key);
    if (existing !== undefined) return existing;
    const va = values[keyA] as number;
    const vb = values[keyB] as number;
    const t = Math.abs(vb - va) < 1e-12 ? 0.5 : (threshold - va) / (vb - va);
    const pa = pointAt(...a);
    const pb = pointAt(...b);
    vertices.push([
      pa[0] + (pb[0] - pa[0]) * t,
      pa[1] + (pb[1] - pa[1]) * t,
      pa[2] + (pb[2] - pa[2]) * t,
    ]);
    const id = vertices.length - 1;
    edgeVertex.set(key, id);
    return id;
  };

  type Corner = [number, number, number];
  // Orient a triangle so its normal points down the field gradient
  // (out of the material), which also handles negative-element
  // cavities where "away from inside corners" is ambiguous.
  const orient = (tri: number[]): number[] => {
    const [p0, p1, p2] = tri.map((v) => vertices[v] as Vec3) as [Vec3, Vec3, Vec3];
    const ab = sub(p1, p0);
    const ac = sub(p2, p0);
    const normal: Vec3 = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];
    const centroid: Vec3 = [
      (p0[0] + p1[0] + p2[0]) / 3,
      (p0[1] + p1[1] + p2[1]) / 3,
      (p0[2] + p1[2] + p2[2]) / 3,
    ];
    const eps = step * 0.5;
    const gradient: Vec3 = [0, 1, 2].map((axis) => {
      const plus = [...centroid] as Vec3;
      const minus = [...centroid] as Vec3;
      plus[axis] = (plus[axis] as number) + eps;
      minus[axis] = (minus[axis] as number) - eps;
      return fieldAt(plus) - fieldAt(minus);
    }) as Vec3;
    return dot(normal, gradient) > 0 ? ([tri[0], tri[2], tri[1]] as number[]) : tri;
  };
  const polygoniseTet = (corners: [Corner, Corner, Corner, Corner]) => {
    const inside = corners.map((c) => (values[index(...c)] as number) >= threshold);
    const count = inside.filter(Boolean).length;
    if (count === 0 || count === 4) return;
    const cross = (a: number, b: number) => crossing(corners[a] as Corner, corners[b] as Corner);
    if (count === 1 || count === 3) {
      const pivot = inside.indexOf(count === 1);
      const others = [0, 1, 2, 3].filter((i) => i !== pivot);
      faces.push(orient(others.map((other) => cross(pivot, other))));
      return;
    }
    const inIdx = [0, 1, 2, 3].filter((i) => inside[i]);
    const outIdx = [0, 1, 2, 3].filter((i) => !inside[i]);
    const [a, b] = inIdx as [number, number];
    const [c, d] = outIdx as [number, number];
    const ac = cross(a, c);
    const ad = cross(a, d);
    const bc = cross(b, c);
    const bd = cross(b, d);
    faces.push(orient([ac, bc, bd]), orient([ac, bd, ad]));
  };

  // Six tetrahedra around the (0,0,0)-(1,1,1) diagonal of each cell.
  const tets: [number, number, number, number][] = [
    [0, 1, 3, 7],
    [0, 1, 5, 7],
    [0, 4, 5, 7],
    [0, 4, 6, 7],
    [0, 2, 6, 7],
    [0, 2, 3, 7],
  ];
  const cornerOffset: Corner[] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        for (const tet of tets) {
          polygoniseTet(
            tet.map((corner) => {
              const offset = cornerOffset[corner] as Corner;
              return [i + offset[0], j + offset[1], k + offset[2]] as Corner;
            }) as [Corner, Corner, Corner, Corner],
          );
        }
      }
    }
  }
  if (faces.length === 0) return null;
  return { vertices, faces, shadeSmooth: true };
}
