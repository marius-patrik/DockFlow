import type { ModelMesh, Vec3 } from '@dockflow/lib/pcb/model-mesh';
import { triangulatePolygon } from '@dockflow/lib/pcb/triangulate-polygon';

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
