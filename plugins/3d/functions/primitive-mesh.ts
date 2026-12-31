import type { BlenderMesh, PrimitiveKind, Vec3 } from './scene-types';

/** Editable mesh for a primitive (slice 2 edit mode): shared vertices,
 * quad faces where the shape allows, so operators (extrude/inset/
 * subdivide/loop topology) work on real topology instead of a
 * triangle soup. Parametric shapes wrap the seam by index. */

function cubeMesh(): BlenderMesh {
  const v: Vec3[] = [
    [-0.5, -0.5, -0.5],
    [0.5, -0.5, -0.5],
    [0.5, 0.5, -0.5],
    [-0.5, 0.5, -0.5],
    [-0.5, -0.5, 0.5],
    [0.5, -0.5, 0.5],
    [0.5, 0.5, 0.5],
    [-0.5, 0.5, 0.5],
  ];
  return {
    vertices: v,
    faces: [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      [1, 2, 6, 5],
    ],
  };
}

function planeMesh(): BlenderMesh {
  return {
    vertices: [
      [-0.5, 0, -0.5],
      [-0.5, 0, 0.5],
      [0.5, 0, 0.5],
      [0.5, 0, -0.5],
    ],
    faces: [[0, 1, 2, 3]],
  };
}

/** Grid of quads from a parametric surface; u wraps when wrapU. */
function parametricMesh(
  point: (u: number, v: number) => Vec3,
  nu: number,
  nv: number,
  wrapU: boolean,
  wrapV = false,
  flip = false,
): BlenderMesh {
  const vertices: Vec3[] = [];
  const cols = wrapU ? nu : nu + 1;
  const rows = wrapV ? nv : nv + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) vertices.push(point(i / nu, j / nv));
  }
  const at = (i: number, j: number) =>
    (wrapV ? ((j % nv) + nv) % nv : j) * cols + (wrapU ? ((i % nu) + nu) % nu : i);
  const faces: number[][] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const face = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      faces.push(flip ? face.reverse() : face);
    }
  }
  return { vertices, faces };
}

export function primitiveMesh(kind: PrimitiveKind): BlenderMesh {
  switch (kind) {
    case 'cube':
      return cubeMesh();
    case 'plane':
      return planeMesh();
    case 'sphere':
      return parametricMesh(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const phi = v * Math.PI;
          return [
            0.5 * Math.sin(phi) * Math.cos(theta),
            0.5 * Math.cos(phi),
            0.5 * Math.sin(phi) * Math.sin(theta),
          ];
        },
        24,
        16,
        true,
        false,
        true,
      );
    case 'cylinder': {
      const side = parametricMesh(
        (u, v) => {
          const theta = u * Math.PI * 2;
          return [0.5 * Math.cos(theta), v - 0.5, 0.5 * Math.sin(theta)];
        },
        24,
        1,
        true,
        false,
        true,
      );
      const bottom = side.vertices.length;
      side.vertices.push([0, -0.5, 0], [0, 0.5, 0]);
      for (let i = 0; i < 24; i++) {
        side.faces.push([bottom, (i + 1) % 24, i]);
        side.faces.push([bottom + 1, 24 + i, 24 + ((i + 1) % 24)]);
      }
      return side;
    }
    case 'cone': {
      const side = parametricMesh(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const r = 0.5 * (1 - v);
          return [r * Math.cos(theta), v - 0.5, r * Math.sin(theta)];
        },
        24,
        1,
        true,
      );
      const bottom = side.vertices.length;
      side.vertices.push([0, -0.5, 0]);
      for (let i = 0; i < 24; i++) side.faces.push([bottom, (i + 1) % 24, i]);
      return side;
    }
    case 'torus':
      return parametricMesh(
        (u, v) => {
          const theta = u * Math.PI * 2;
          const phi = v * Math.PI * 2;
          const r = 0.35 + 0.15 * Math.cos(phi);
          return [r * Math.cos(theta), 0.15 * Math.sin(phi), r * Math.sin(theta)];
        },
        32,
        16,
        true,
        true,
      );
  }
}
