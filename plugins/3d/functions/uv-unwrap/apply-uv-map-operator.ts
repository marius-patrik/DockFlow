import type { BlenderMesh, BlenderUvMap, Vec2 } from '../scene-types';
import { clamp } from './clamp';
import type { UvMapOperator } from './uv-unwrap-types';
import { withUv } from './with-uv';

export function applyUvMapOperator(
  mesh: BlenderMesh,
  operator: UvMapOperator,
  options: { name?: string | undefined; index?: number | undefined } = {},
): BlenderMesh {
  const { result, data } = withUv(mesh);
  const uniqueName = (base: string) => {
    let name = base.trim() || 'UVMap';
    let suffix = 1;
    while (data.maps.some((map) => map.name === name)) name = `${base}.${suffix++}`;
    return name;
  };
  const index = clamp(Math.round(options.index ?? data.activeIndex), 0, data.maps.length - 1);
  switch (operator) {
    case 'add': {
      const map: BlenderUvMap = {
        name: uniqueName(options.name ?? 'UVMap'),
        uvs: result.faces.map((face) => face.map(() => [0, 0] as Vec2)),
        pinned: result.faces.map((face) => face.map(() => false)),
      };
      data.maps.push(map);
      data.activeIndex = data.maps.length - 1;
      break;
    }
    case 'duplicate': {
      const source = data.maps[index] as BlenderUvMap;
      data.maps.push({
        name: uniqueName(options.name ?? source.name),
        uvs: structuredClone(source.uvs),
        pinned: structuredClone(source.pinned),
      });
      data.activeIndex = data.maps.length - 1;
      break;
    }
    case 'remove': {
      if (data.maps.length <= 1) break;
      data.maps.splice(index, 1);
      data.activeIndex = clamp(data.activeIndex, 0, data.maps.length - 1);
      data.renderIndex = clamp(data.renderIndex, 0, data.maps.length - 1);
      break;
    }
    case 'rename': {
      const map = data.maps[index] as BlenderUvMap;
      const name = (options.name ?? '').trim();
      if (name && !data.maps.some((other) => other !== map && other.name === name)) map.name = name;
      break;
    }
    case 'setActive':
      data.activeIndex = index;
      break;
    case 'setRender':
      data.renderIndex = index;
      break;
    case 'copyToActive': {
      const source = data.maps[index] as BlenderUvMap;
      const target = data.maps[data.activeIndex] as BlenderUvMap;
      target.uvs = structuredClone(source.uvs);
      break;
    }
  }
  return result;
}
