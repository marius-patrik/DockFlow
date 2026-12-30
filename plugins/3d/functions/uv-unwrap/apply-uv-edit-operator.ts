import type { BlenderMesh, Vec2 } from '../scene-types';
import { clamp } from './clamp';
import { faceAreaUv } from './face-area-uv';
import { faceArea3d } from './face-area3d';
import { islandBounds } from './island-bounds';
import { packUvIslands } from './pack-uv-islands';
import { translateIsland } from './translate-island';
import { uvIslands } from './uv-islands';
import { EPS, type UvEditOperator, type UvEditOptions } from './uv-unwrap-types';
import { withUv } from './with-uv';

export function applyUvEditOperator(
  mesh: BlenderMesh,
  operator: UvEditOperator,
  options: UvEditOptions = {},
): BlenderMesh {
  const { result, map } = withUv(mesh);
  const islands = uvIslands(result, map);
  const targetIslands =
    options.island !== undefined && islands[options.island]
      ? [islands[options.island] as number[]]
      : islands;
  const eachCorner = (island: number[], fn: (uv: Vec2, face: number, corner: number) => Vec2) => {
    for (const face of island)
      map.uvs[face] = (map.uvs[face] as Vec2[]).map((uv, corner) => fn(uv, face, corner));
  };
  switch (operator) {
    case 'pack':
      packUvIslands(result, map, options);
      break;
    case 'averageIslandScale': {
      // Scale each island so UV area / 3D area matches the median
      // texel density, keeping island centres fixed.
      const densities = islands.map((island) => {
        const uvArea = island.reduce((sum, face) => sum + faceAreaUv(map, face), 0);
        const area3d = island.reduce(
          (sum, face) => sum + faceArea3d(result, result.faces[face] as number[]),
          0,
        );
        return area3d > EPS ? uvArea / area3d : 0;
      });
      const sorted = [...densities].filter((d) => d > 0).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 1;
      islands.forEach((island, index) => {
        const density = densities[index] as number;
        if (density <= EPS) return;
        const factor = Math.sqrt(median / density);
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => [
          centerU + (u - centerU) * factor,
          centerV + (v - centerV) * factor,
        ]);
      });
      break;
    }
    case 'minimizeStretch': {
      // Relax each corner toward the average of its UV neighbours
      // (same-vertex corners in the island + face neighbours),
      // pinned corners stay fixed.
      const iterations = clamp(Math.round(options.iterations ?? 10), 1, 200);
      const blend = clamp(options.blend ?? 0.5, 0, 1);
      for (let round = 0; round < iterations; round++) {
        const next = structuredClone(map.uvs);
        result.faces.forEach((face, faceIndex) => {
          face.forEach((vertex, corner) => {
            if (map.pinned?.[faceIndex]?.[corner]) return;
            const neighboursUv: Vec2[] = [];
            const prev = map.uvs[faceIndex]?.[(corner + face.length - 1) % face.length] as Vec2;
            const following = map.uvs[faceIndex]?.[(corner + 1) % face.length] as Vec2;
            neighboursUv.push(prev, following);
            result.faces.forEach((otherFace, otherIndex) => {
              if (otherIndex === faceIndex) return;
              const otherCorner = otherFace.indexOf(vertex);
              if (otherCorner < 0) return;
              const uv = map.uvs[otherIndex]?.[otherCorner] as Vec2;
              const own = map.uvs[faceIndex]?.[corner] as Vec2;
              if (Math.abs(uv[0] - own[0]) < 1e-6 && Math.abs(uv[1] - own[1]) < 1e-6)
                neighboursUv.push(
                  map.uvs[otherIndex]?.[
                    (otherCorner + otherFace.length - 1) % otherFace.length
                  ] as Vec2,
                  map.uvs[otherIndex]?.[(otherCorner + 1) % otherFace.length] as Vec2,
                );
            });
            const average: Vec2 = [0, 0];
            for (const uv of neighboursUv) {
              average[0] += uv[0];
              average[1] += uv[1];
            }
            average[0] /= neighboursUv.length;
            average[1] /= neighboursUv.length;
            const own = map.uvs[faceIndex]?.[corner] as Vec2;
            (next[faceIndex] as Vec2[])[corner] = [
              own[0] + (average[0] - own[0]) * blend,
              own[1] + (average[1] - own[1]) * blend,
            ];
          });
        });
        map.uvs = next;
      }
      break;
    }
    case 'alignX':
    case 'alignY':
    case 'alignAuto': {
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const axis =
          operator === 'alignX'
            ? 0
            : operator === 'alignY'
              ? 1
              : bounds.width >= bounds.height
                ? 1
                : 0;
        // Rotate the island so its longer axis is horizontal (auto)
        // or align island min edge to 0 on the chosen axis.
        if (operator === 'alignAuto' && bounds.height > bounds.width) {
          const centerU = (bounds.minU + bounds.maxU) / 2;
          const centerV = (bounds.minV + bounds.maxV) / 2;
          eachCorner(island, ([u, v]) => [centerU + (v - centerV), centerV - (u - centerU)]);
        } else {
          const offset = axis === 0 ? -bounds.minU : -bounds.minV;
          translateIsland(map, island, axis === 0 ? offset : 0, axis === 1 ? offset : 0);
        }
      }
      break;
    }
    case 'weld': {
      const distance = clamp(options.distance ?? 0.001, 0, 1);
      const corners: Array<{ face: number; corner: number; uv: Vec2 }> = [];
      map.uvs.forEach((faceUvs, face) => {
        faceUvs.forEach((uv, corner) => {
          corners.push({ face, corner, uv });
        });
      });
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i] as (typeof corners)[number];
        const group = [a];
        for (let j = i + 1; j < corners.length; j++) {
          const b = corners[j] as (typeof corners)[number];
          if (Math.hypot(a.uv[0] - b.uv[0], a.uv[1] - b.uv[1]) <= distance) group.push(b);
        }
        if (group.length < 2) continue;
        const average: Vec2 = [0, 0];
        for (const entry of group) {
          average[0] += entry.uv[0];
          average[1] += entry.uv[1];
        }
        average[0] /= group.length;
        average[1] /= group.length;
        for (const entry of group) {
          (map.uvs[entry.face] as Vec2[])[entry.corner] = [...average] as Vec2;
          entry.uv = average;
        }
      }
      break;
    }
    case 'stitch': {
      // Average corner UVs of the same vertex across seam edges so
      // islands join back together.
      const byVertex = new Map<number, Array<{ face: number; corner: number }>>();
      result.faces.forEach((face, faceIndex) => {
        face.forEach((vertex, corner) => {
          const list = byVertex.get(vertex) ?? [];
          list.push({ face: faceIndex, corner });
          byVertex.set(vertex, list);
        });
      });
      for (const list of byVertex.values()) {
        if (list.length < 2) continue;
        const average: Vec2 = [0, 0];
        for (const entry of list) {
          const uv = map.uvs[entry.face]?.[entry.corner] as Vec2;
          average[0] += uv[0];
          average[1] += uv[1];
        }
        average[0] /= list.length;
        average[1] /= list.length;
        for (const entry of list)
          (map.uvs[entry.face] as Vec2[])[entry.corner] = [...average] as Vec2;
      }
      break;
    }
    case 'mirrorX':
    case 'mirrorY':
    case 'flipX':
    case 'flipY':
    case 'rotate90': {
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => {
          switch (operator) {
            case 'mirrorX':
            case 'flipX':
              return [2 * centerU - u, v];
            case 'mirrorY':
            case 'flipY':
              return [u, 2 * centerV - v];
            default:
              return [centerU + (v - centerV), centerV - (u - centerU)];
          }
        });
      }
      break;
    }
    case 'sortIslands': {
      // Largest island first, shelf order top-left: repack sorted
      // by area (packUvIslands preserves island order input via
      // uvIslands face order, so sort by translating manually).
      const sorted = [...islands].sort(
        (a, b) =>
          b.reduce((sum, face) => sum + faceAreaUv(map, face), 0) -
          a.reduce((sum, face) => sum + faceAreaUv(map, face), 0),
      );
      const margin = clamp(options.margin ?? 0.01, 0, 0.25);
      let x = margin;
      let y = margin;
      let shelfHeight = 0;
      for (const island of sorted) {
        const bounds = islandBounds(map, island);
        if (x + bounds.width > 1 - margin && x > margin) {
          x = margin;
          y += shelfHeight + margin;
          shelfHeight = 0;
        }
        translateIsland(map, island, x - bounds.minU, y - bounds.minV);
        x += bounds.width + margin;
        shelfHeight = Math.max(shelfHeight, bounds.height);
      }
      break;
    }
    case 'snapPixels':
    case 'snapGrid': {
      const step =
        operator === 'snapPixels'
          ? 1 / clamp(Math.round(options.resolution ?? 1024), 16, 16384)
          : clamp(options.step ?? 0.0625, 0.0001, 1);
      for (const island of targetIslands)
        eachCorner(island, ([u, v]) => [Math.round(u / step) * step, Math.round(v / step) * step]);
      break;
    }
    case 'pinAll':
    case 'unpinAll': {
      const value = operator === 'pinAll';
      for (const island of targetIslands)
        for (const face of island)
          (map.pinned as boolean[][])[face] = (result.faces[face] as number[]).map(() => value);
      break;
    }
    case 'transform': {
      const move = options.move ?? [0, 0];
      const rotate = ((options.rotateDeg ?? 0) * Math.PI) / 180;
      const scale = options.scale ?? [1, 1];
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => {
          const du = (u - centerU) * scale[0];
          const dv = (v - centerV) * scale[1];
          return [
            centerU + du * Math.cos(rotate) - dv * Math.sin(rotate) + move[0],
            centerV + du * Math.sin(rotate) + dv * Math.cos(rotate) + move[1],
          ];
        });
      }
      break;
    }
  }
  return result;
}
