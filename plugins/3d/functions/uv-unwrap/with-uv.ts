import type { BlenderMesh, BlenderUvData, BlenderUvMap } from '../scene-types';
import { cloneMesh } from './clone-mesh';
import { normalizeUvData } from './normalize-uv-data';

export function withUv(mesh: BlenderMesh): {
  result: BlenderMesh;
  data: BlenderUvData;
  map: BlenderUvMap;
} {
  const result = cloneMesh(mesh);
  result.uv = normalizeUvData(result);
  return { result, data: result.uv, map: result.uv.maps[result.uv.activeIndex] as BlenderUvMap };
}
