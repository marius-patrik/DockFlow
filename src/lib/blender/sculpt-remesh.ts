import type { BlenderMesh, Vec3 } from './scene-types';
import { cloneSculptMesh } from './sculpt';

/** Sculpt remeshing (slice 14): voxel remesh (occupancy grid,
 * exposed faces welded manifold) and dyntopo detail flood (split
 * long edges in range, triangulating, mask/colour interpolated,
 * face sets carried to child faces). */

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const cloneMesh = cloneSculptMesh;
type SculptData = NonNullable<BlenderMesh['sculpt']>;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function pointInMesh(mesh: BlenderMesh, point: Vec3): boolean {
  // Ray casting along +X with a deterministic jitter on ties.
  let crossings = 0;
  for (const face of mesh.faces) {
    for (let i = 1; i < face.length - 1; i++) {
      const a = mesh.vertices[face[0] as number] as Vec3;
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      const e1 = sub(b, a);
      const e2 = sub(c, a);
      const p: Vec3 = [0, -e2[2], e2[1]];
      const det = dot(e1, p);
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det;
      const t = sub(point, a);
      const u = dot(t, p) * inv;
      if (u < 0 || u > 1) continue;
      const q: Vec3 = [
        t[1] * e1[2] - t[2] * e1[1],
        t[2] * e1[0] - t[0] * e1[2],
        t[0] * e1[1] - t[1] * e1[0],
      ];
      const v = q[0] * inv;
      if (v < 0 || u + v > 1) continue;
      const distance = dot(e2, q) * inv;
      if (distance > 1e-9) crossings++;
    }
  }
  return crossings % 2 === 1;
}

/** Voxel remesh (Ctrl+R): occupancy grid over the mesh bounds,
 * exposed voxel faces welded into a manifold quad mesh. Sculpt
 * mask/face-sets reset (new topology), as in Blender. */
export function voxelRemesh(mesh: BlenderMesh, voxelSize: number): BlenderMesh {
  const size = clamp(voxelSize, 0.001, 10);
  if (mesh.vertices.length === 0) return cloneMesh(mesh);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const v of mesh.vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, v[axis] as number);
      max[axis] = Math.max(max[axis] as number, v[axis] as number);
    }
  }
  const dims = [0, 1, 2].map((axis) =>
    Math.max(1, Math.min(128, Math.ceil(((max[axis] as number) - (min[axis] as number)) / size))),
  ) as [number, number, number];
  const occupied = new Set<string>();
  for (let z = 0; z < dims[2]; z++) {
    for (let y = 0; y < dims[1]; y++) {
      for (let x = 0; x < dims[0]; x++) {
        // Epsilon offset keeps the occupancy ray off face diagonals.
        const centre: Vec3 = [
          min[0] + (x + 0.5) * size,
          min[1] + (y + 0.5) * size + size * 1e-4,
          min[2] + (z + 0.5) * size + size * 2e-4,
        ];
        if (pointInMesh(mesh, centre)) occupied.add(`${x},${y},${z}`);
      }
    }
  }
  const vertices: Vec3[] = [];
  const vertexIndex = new Map<string, number>();
  const corner = (x: number, y: number, z: number): number => {
    const key = `${x},${y},${z}`;
    let index = vertexIndex.get(key);
    if (index === undefined) {
      index = vertices.length;
      vertexIndex.set(key, index);
      vertices.push([min[0] + x * size, min[1] + y * size, min[2] + z * size]);
    }
    return index;
  };
  const faces: number[][] = [];
  const directions: Array<{ d: Vec3; quad: (x: number, y: number, z: number) => number[] }> = [
    {
      d: [1, 0, 0],
      quad: (x, y, z) => [
        corner(x + 1, y, z),
        corner(x + 1, y + 1, z),
        corner(x + 1, y + 1, z + 1),
        corner(x + 1, y, z + 1),
      ],
    },
    {
      d: [-1, 0, 0],
      quad: (x, y, z) => [
        corner(x, y, z + 1),
        corner(x, y + 1, z + 1),
        corner(x, y + 1, z),
        corner(x, y, z),
      ],
    },
    {
      d: [0, 1, 0],
      quad: (x, y, z) => [
        corner(x, y + 1, z + 1),
        corner(x + 1, y + 1, z + 1),
        corner(x + 1, y + 1, z),
        corner(x, y + 1, z),
      ],
    },
    {
      d: [0, -1, 0],
      quad: (x, y, z) => [
        corner(x, y, z),
        corner(x + 1, y, z),
        corner(x + 1, y, z + 1),
        corner(x, y, z + 1),
      ],
    },
    {
      d: [0, 0, 1],
      quad: (x, y, z) => [
        corner(x, y, z + 1),
        corner(x + 1, y, z + 1),
        corner(x + 1, y + 1, z + 1),
        corner(x, y + 1, z + 1),
      ],
    },
    {
      d: [0, 0, -1],
      quad: (x, y, z) => [
        corner(x + 1, y, z),
        corner(x, y, z),
        corner(x, y + 1, z),
        corner(x + 1, y + 1, z),
      ],
    },
  ];
  for (const key of occupied) {
    const [x, y, z] = key.split(',').map(Number) as [number, number, number];
    for (const { d, quad } of directions) {
      if (!occupied.has(`${x + d[0]},${y + d[1]},${z + d[2]}`)) faces.push(quad(x, y, z));
    }
  }
  return {
    vertices,
    faces,
    shadeSmooth: mesh.shadeSmooth,
    sculpt: {
      mask: vertices.map(() => 0),
      faceSets: faces.map(() => 0),
      colors: vertices.map((): Vec3 => [1, 1, 1]),
    },
  };
}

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
