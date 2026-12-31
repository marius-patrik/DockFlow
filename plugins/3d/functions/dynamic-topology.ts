import type { BlenderMesh, Vec3 } from './scene-types';
import { cloneMesh, type SculptData } from './sculpt-remesh';
import { clamp } from './sculpt-remesh-clamp';
import { sub } from './sculpt-remesh-sub';

/** Dyntopo detail flood: split every edge longer than detailSize
 * whose midpoint lies within radius of centre (whole mesh when
 * radius is 0), triangulating faces. Mask/colour interpolate to new
 * vertices; face sets carry to child faces. Iterates until no long
 * edge remains in range or the vertex cap is hit. */
export function dynamicTopology(
  mesh: BlenderMesh,
  centre: Vec3,
  radius: number,
  detailSize: number,
): BlenderMesh {
  let result = cloneMesh(mesh);
  const detail = clamp(detailSize, 0.001, 10);
  for (let pass = 0; pass < 12; pass++) {
    const data = result.sculpt as SculptData;
    const splits = new Map<string, number>();
    const vertices = result.vertices.map((v) => [...v] as Vec3);
    const mask = [...data.mask];
    const colors = data.colors.map((c) => [...c] as Vec3);
    const midpointOf = (a: number, b: number): number => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      let index = splits.get(key);
      if (index === undefined) {
        const va = result.vertices[a] as Vec3;
        const vb = result.vertices[b] as Vec3;
        index = vertices.length;
        splits.set(key, index);
        vertices.push([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]);
        mask.push(((data.mask[a] as number) + (data.mask[b] as number)) / 2);
        const ca = data.colors[a] as Vec3;
        const cb = data.colors[b] as Vec3;
        colors.push([(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2]);
      }
      return index;
    };
    const edgeLong = (a: number, b: number): boolean => {
      const va = result.vertices[a] as Vec3;
      const vb = result.vertices[b] as Vec3;
      if (Math.hypot(...sub(va, vb)) <= detail) return false;
      if (radius <= 0) return true;
      const mid: Vec3 = [(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2];
      return Math.hypot(...sub(mid, centre)) <= radius;
    };
    const faces: number[][] = [];
    const faceSets: number[] = [];
    let splitCount = 0;
    result.faces.forEach((face, faceIndex) => {
      const setId = data.faceSets[faceIndex] as number;
      // Fan-triangulate, then split each triangle's long edges.
      for (let i = 1; i < face.length - 1; i++) {
        const tri = [face[0] as number, face[i] as number, face[i + 1] as number];
        const mids = tri.map((a, j) => {
          const b = tri[(j + 1) % 3] as number;
          return edgeLong(a, b) ? midpointOf(a, b) : -1;
        });
        const [mab, mbc, mca] = mids as [number, number, number];
        const [a, b, c] = tri as [number, number, number];
        const emit = (f: number[]) => {
          faces.push(f);
          faceSets.push(setId);
        };
        const count = mids.filter((m) => m >= 0).length;
        if (count === 0) {
          emit(tri);
        } else if (count === 3) {
          splitCount++;
          emit([a, mab, mca]);
          emit([mab, b, mbc]);
          emit([mca, mbc, c]);
          emit([mab, mbc, mca]);
        } else if (count === 1) {
          splitCount++;
          if (mab >= 0) {
            emit([a, mab, c]);
            emit([mab, b, c]);
          } else if (mbc >= 0) {
            emit([a, b, mbc]);
            emit([a, mbc, c]);
          } else {
            emit([a, b, mca]);
            emit([mca, b, c]);
          }
        } else {
          splitCount++;
          // Two long edges: split the corner between them, quad rest.
          if (mab < 0) {
            emit([a, b, mbc]);
            emit([a, mbc, mca]);
            emit([mbc, c, mca]);
          } else if (mbc < 0) {
            emit([mab, b, c]);
            emit([a, mab, mca]);
            emit([mab, c, mca]);
          } else {
            emit([a, mab, mca]);
            emit([mab, b, c]);
            emit([mab, c, mca]);
          }
        }
      }
    });
    result = {
      vertices,
      faces,
      shadeSmooth: result.shadeSmooth,
      sculpt: { mask, faceSets, colors },
    };
    if (splitCount === 0 || vertices.length > 200000) break;
  }
  return result;
}
