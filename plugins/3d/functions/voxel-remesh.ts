import type { BlenderMesh, Vec3 } from './scene-types';
import { cloneMesh } from './sculpt-remesh';
import { clamp } from './sculpt-remesh-clamp';
import { dot } from './sculpt-remesh-dot';
import { sub } from './sculpt-remesh-sub';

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
