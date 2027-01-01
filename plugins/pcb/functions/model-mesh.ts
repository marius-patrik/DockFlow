/**
 * Triangulated 3D model mesh (PCB slice 41, .agents/requirements/kicad-view3d-models.md):
 * the one evaluated form STEP/VRML parsers produce and the board scene,
 * canvas and exporters consume. Vertices are mm in right-handed z-up
 * model space (x right, y back, z up); faces are index triples.
 */
export type Vec3 = [number, number, number];

export interface ModelMesh {
  name: string;
  vertices: Vec3[];
  /** Triangle index triples into `vertices`. */
  faces: Array<[number, number, number]>;
  colour?: string | undefined;
  /** 0 = transparent, 1 = opaque. */
  opacity?: number | undefined;
}

export interface ParsedModel {
  meshes: ModelMesh[];
  diagnostics: string[];
}

export function meshBounds(meshes: ModelMesh[]): { min: Vec3; max: Vec3 } | null {
  let min: Vec3 | null = null;
  let max: Vec3 | null = null;
  for (const mesh of meshes)
    for (const v of mesh.vertices) {
      if (!min || !max) {
        min = [...v];
        max = [...v];
        continue;
      }
      for (let i = 0; i < 3; i += 1) {
        min[i] = Math.min(min[i]!, v[i]!);
        max[i] = Math.max(max[i]!, v[i]!);
      }
    }
  return min && max ? { min, max } : null;
}

/** Fan-triangulate a polygon (vertex indices), dropping degenerate ears. */
export function triangulatePolygon(
  vertices: Vec3[],
  polygon: number[],
): Array<[number, number, number]> {
  const faces: Array<[number, number, number]> = [];
  for (let i = 1; i + 1 < polygon.length; i += 1) {
    const tri: [number, number, number] = [polygon[0]!, polygon[i]!, polygon[i + 1]!];
    if (new Set(tri).size < 3) continue;
    const [a, b, c] = tri.map((index) => vertices[index]!) as [Vec3, Vec3, Vec3];
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const area2 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (area2 > 1e-12) faces.push(tri);
  }
  return faces;
}

export interface MeshTransform {
  offset?: Vec3 | undefined;
  /** Euler degrees, applied z then y then x (KiCad model rotate order). */
  rotation?: Vec3 | undefined;
  scale?: Vec3 | undefined;
}

const rotateAxis = (v: Vec3, axis: 0 | 1 | 2, degrees: number): Vec3 => {
  if (!degrees) return v;
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const [x, y, z] = v;
  if (axis === 0) return [x, y * cos - z * sin, y * sin + z * cos];
  if (axis === 1) return [x * cos + z * sin, y, -x * sin + z * cos];
  return [x * cos - y * sin, x * sin + y * cos, z];
};

/** Apply offset/rotation/scale to every vertex (faces and colour kept). */
export function transformModelMesh(mesh: ModelMesh, transform: MeshTransform): ModelMesh {
  const scale = transform.scale ?? [1, 1, 1];
  const rotation = transform.rotation ?? [0, 0, 0];
  const offset = transform.offset ?? [0, 0, 0];
  return {
    ...mesh,
    vertices: mesh.vertices.map((v) => {
      const scaled: Vec3 = [v[0] * scale[0], v[1] * scale[1], v[2] * scale[2]];
      const rotated = rotateAxis(
        rotateAxis(rotateAxis(scaled, 2, rotation[2]), 1, rotation[1]),
        0,
        rotation[0],
      );
      return [rotated[0] + offset[0], rotated[1] + offset[1], rotated[2] + offset[2]];
    }),
  };
}

/** Axis-aligned box mesh centred at `center` (VRML Box, placeholders). */
export function boxMesh(name: string, center: Vec3, size: Vec3, colour?: string): ModelMesh {
  const [cx, cy, cz] = center;
  const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const vertices: Vec3[] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const quads = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ];
  return {
    name,
    vertices,
    faces: quads.flatMap((quad) => triangulatePolygon(vertices, quad)),
    ...(colour ? { colour } : {}),
  };
}
