import type { StlPreview, Vec3 } from '@dockflow/lib/github-repo-home';

function stlTriangles(bytes: Uint8Array): { triangles: Vec3[][]; format: 'binary' | 'ascii' } {
  if (bytes.length >= 84) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (count > 0 && 84 + count * 50 <= bytes.length) {
      const triangles: Vec3[][] = [];
      for (let index = 0; index < Math.min(count, 20000); index += 1) {
        const base = 84 + index * 50 + 12;
        const triangle: Vec3[] = [];
        for (let vertex = 0; vertex < 3; vertex += 1) {
          const offset = base + vertex * 12;
          triangle.push([
            view.getFloat32(offset, true),
            view.getFloat32(offset + 4, true),
            view.getFloat32(offset + 8, true),
          ]);
        }
        triangles.push(triangle);
      }
      return { triangles, format: 'binary' };
    }
  }
  const text = new TextDecoder().decode(bytes);
  const vertices: Vec3[] = [];
  for (const match of text.matchAll(/vertex\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g)) {
    vertices.push([Number(match[1]), Number(match[2]), Number(match[3])]);
    if (vertices.length >= 60000) break;
  }
  const triangles: Vec3[][] = [];
  for (let index = 0; index + 2 < vertices.length; index += 3)
    triangles.push([vertices[index]!, vertices[index + 1]!, vertices[index + 2]!]);
  return { triangles, format: 'ascii' };
}

/** Parse STL bytes (binary or ASCII) into a shaded isometric preview. */
export function parseStl(bytes: Uint8Array): StlPreview | null {
  const { triangles, format } = stlTriangles(bytes);
  if (!triangles.length) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const triangle of triangles)
    for (const vertex of triangle)
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis] ?? 0, vertex[axis] ?? 0);
        max[axis] = Math.max(max[axis] ?? 0, vertex[axis] ?? 0);
      }
  const centre: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const scale = 34 / Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-9);
  // Isometric projection: x right-down, y left-down, z up.
  const project = ([x, y, z]: Vec3): [number, number, number] => {
    const dx = (x - centre[0]) * scale;
    const dy = (y - centre[1]) * scale;
    const dz = (z - centre[2]) * scale;
    return [50 + (dx - dy) * 0.866, 37.5 + (dx + dy) * 0.5 - dz, dx + dy - dz];
  };
  const light: Vec3 = [0.4, -0.5, 0.75];
  const polygons = triangles
    .map((triangle) => {
      const [a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]] = triangle;
      const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal: Vec3 = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...normal) || 1;
      const shade =
        0.35 +
        0.65 *
          Math.abs((normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2]) / length);
      const projected = triangle.map(project);
      return {
        points: projected.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
        shade: Math.round(shade * 100) / 100,
        depth: projected.reduce((sum, point) => sum + point[2], 0),
      };
    })
    .sort((a, b) => a.depth - b.depth)
    .map(({ points, shade }) => ({ points, shade }));
  return { triangleCount: triangles.length, polygons, bounds: { min, max }, format };
}
