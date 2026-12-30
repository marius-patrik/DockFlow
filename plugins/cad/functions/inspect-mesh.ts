import { meshBounds } from './mesh-bounds';
import { normalize } from './normalize';
import { triangleArea } from './triangle-area';
import type { CadMeshInspect } from './viewport';
import type { CadVec3 } from './viewport-types';

/** Signed-tetra volume + area-weighted centroid over an indexed mesh. */
export function inspectMesh(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  pullDirection: CadVec3 = [0, 0, 1],
): CadMeshInspect {
  const bounds = meshBounds(positions);
  let volume = 0;
  let surfaceArea = 0;
  const centroid: CadVec3 = [0, 0, 0];
  const draft = { positive: 0, neutral: 0, negative: 0 };
  const pull = normalize(pullDirection);
  const vertex = (index: number): CadVec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  let triangles = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = vertex(indices[i] ?? 0);
    const b = vertex(indices[i + 1] ?? 0);
    const c = vertex(indices[i + 2] ?? 0);
    if (![...a, ...b, ...c].every(Number.isFinite)) continue;
    triangles++;
    const area = triangleArea(a, b, c);
    surfaceArea += area;
    const tetra =
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
    volume += tetra;
    for (let axis = 0; axis < 3; axis++) {
      centroid[axis] =
        (centroid[axis] ?? 0) + (((a[axis] ?? 0) + (b[axis] ?? 0) + (c[axis] ?? 0)) / 4) * tetra;
    }
    const u: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: CadVec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = normalize([
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ]);
    const facing = normal[0] * pull[0] + normal[1] * pull[1] + normal[2] * pull[2];
    if (facing > 0.05) draft.positive++;
    else if (facing < -0.05) draft.negative++;
    else draft.neutral++;
  }
  const centreOfMass: CadVec3 | null =
    Math.abs(volume) > 1e-9
      ? [centroid[0] / volume, centroid[1] / volume, centroid[2] / volume]
      : (bounds?.centre ?? null);
  return {
    bounds,
    centreOfMass,
    surfaceArea,
    volume: Math.abs(volume),
    triangleCount: triangles,
    draft,
    // Mean wall estimate for a closed solid: 2V/A.
    thicknessEstimate: surfaceArea > 0 ? (2 * Math.abs(volume)) / surfaceArea : null,
  };
}
