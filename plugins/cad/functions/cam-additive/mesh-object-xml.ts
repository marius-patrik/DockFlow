import type { Vec3 } from './additive-catalogue';
import { xmlEscape } from './xml-escape';

export function meshObjectXml(
  id: number,
  name: string,
  mesh: { vertices: Vec3[]; triangles: Array<[number, number, number]> },
): string {
  const vertices = mesh.vertices
    .map((v) => `<vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}"/>`)
    .join('');
  const triangles = mesh.triangles
    .map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`)
    .join('');
  return `<object id="${id}" name="${xmlEscape(name)}" type="model"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object>`;
}
