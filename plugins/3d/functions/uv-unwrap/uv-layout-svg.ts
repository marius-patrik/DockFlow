import type { BlenderMesh, BlenderUvMap } from '../scene-types';
import { normalizeUvData } from './normalize-uv-data';

/** UV layout export as SVG (unit square, V flipped for image space). */
export function uvLayoutSvg(mesh: BlenderMesh, size = 1024): string {
  const data = normalizeUvData(mesh);
  const map = data.maps[data.activeIndex] as BlenderUvMap;
  const polygons = map.uvs
    .map((faceUvs) => {
      const points = faceUvs
        .map(([u, v]) => `${(u * size).toFixed(2)},${((1 - v) * size).toFixed(2)}`)
        .join(' ');
      return `<polygon points="${points}" fill="none" stroke="#4da3ff" stroke-width="1"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#1a1a1a"/>${polygons}</svg>`;
}
