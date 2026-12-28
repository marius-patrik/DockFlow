import type { BlenderMesh, BlenderUvMap, Vec2, Vec3 } from '../scene-types';
import type { UvEditOperator, UvEditOptions } from './part-01';
import {
  EPS,
  clamp,
  normalizeUvData,
  withUv,
  uvIslands,
  islandBounds,
  translateIsland,
  packUvIslands,
  sub3,
  dot3,
  normalize3,
  meshBounds,
} from './part-01';
import { faceArea3d, faceAreaUv } from './part-02';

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

export interface UvStatistics {
  maps: Array<{ name: string; active: boolean; render: boolean }>;
  seamCount: number;
  islandCount: number;
  islands: Array<{ faces: number; width: number; height: number; uvArea: number }>;
  coverage: number;
  pinnedCorners: number;
  distortion: { meanAreaRatio: number; maxAreaRatio: number; meanAngleDeg: number };
  texelDensity: { min: number; max: number; median: number };
  generatedBounds: { min: Vec3; max: Vec3 };
}

export function uvStatistics(mesh: BlenderMesh): UvStatistics {
  const data = normalizeUvData(mesh);
  const map = data.maps[data.activeIndex] as BlenderUvMap;
  const islands = uvIslands(mesh, map);
  let coverage = 0;
  const areaRatios: number[] = [];
  const angleErrors: number[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    const uvArea = faceAreaUv(map, faceIndex);
    coverage += uvArea;
    const area3d = faceArea3d(mesh, face);
    if (area3d > EPS && uvArea > EPS) areaRatios.push(uvArea / area3d);
    // Angle distortion: compare corner angles 3D vs UV.
    face.forEach((vertex, corner) => {
      const prev = face[(corner + face.length - 1) % face.length] as number;
      const next = face[(corner + 1) % face.length] as number;
      const a3 = normalize3(sub3(mesh.vertices[prev] as Vec3, mesh.vertices[vertex] as Vec3));
      const b3 = normalize3(sub3(mesh.vertices[next] as Vec3, mesh.vertices[vertex] as Vec3));
      const angle3d = Math.acos(clamp(dot3(a3, b3), -1, 1));
      const uv = map.uvs[faceIndex]?.[corner] as Vec2;
      const uvPrev = map.uvs[faceIndex]?.[(corner + face.length - 1) % face.length] as Vec2;
      const uvNext = map.uvs[faceIndex]?.[(corner + 1) % face.length] as Vec2;
      const a2: Vec2 = [uvPrev[0] - uv[0], uvPrev[1] - uv[1]];
      const b2: Vec2 = [uvNext[0] - uv[0], uvNext[1] - uv[1]];
      const lenA = Math.hypot(a2[0], a2[1]);
      const lenB = Math.hypot(b2[0], b2[1]);
      if (lenA < EPS || lenB < EPS) return;
      const angleUv = Math.acos(clamp((a2[0] * b2[0] + a2[1] * b2[1]) / (lenA * lenB), -1, 1));
      angleErrors.push(Math.abs(angle3d - angleUv));
    });
  });
  const densities = islands
    .map((island) => {
      const uvArea = island.reduce((sum, face) => sum + faceAreaUv(map, face), 0);
      const area3d = island.reduce(
        (sum, face) => sum + faceArea3d(mesh, mesh.faces[face] as number[]),
        0,
      );
      return area3d > EPS ? uvArea / area3d : 0;
    })
    .filter((d) => d > 0)
    .sort((a, b) => a - b);
  const medianRatio = areaRatios.length
    ? ([...areaRatios].sort((a, b) => a - b)[Math.floor(areaRatios.length / 2)] as number)
    : 1;
  const { min, max } = meshBounds(mesh);
  return {
    maps: data.maps.map((entry, index) => ({
      name: entry.name,
      active: index === data.activeIndex,
      render: index === data.renderIndex,
    })),
    seamCount: data.seams.length,
    islandCount: islands.length,
    islands: islands.map((island) => {
      const bounds = islandBounds(map, island);
      return {
        faces: island.length,
        width: bounds.width,
        height: bounds.height,
        uvArea: island.reduce((sum, face) => sum + faceAreaUv(map, face), 0),
      };
    }),
    coverage,
    pinnedCorners: (map.pinned ?? []).flat().filter(Boolean).length,
    distortion: {
      meanAreaRatio: areaRatios.length
        ? areaRatios.reduce((sum, ratio) => sum + Math.abs(Math.log(ratio / medianRatio)), 0) /
          areaRatios.length
        : 0,
      maxAreaRatio: areaRatios.length
        ? Math.max(...areaRatios.map((ratio) => Math.abs(Math.log(ratio / medianRatio))))
        : 0,
      meanAngleDeg: angleErrors.length
        ? (angleErrors.reduce((sum, error) => sum + error, 0) / angleErrors.length) *
          (180 / Math.PI)
        : 0,
    },
    texelDensity: {
      min: densities[0] ?? 0,
      max: densities[densities.length - 1] ?? 0,
      median: densities[Math.floor(densities.length / 2)] ?? 0,
    },
    generatedBounds: { min, max },
  };
}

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

/** UV test grid / colour grid image as SVG (checker + coloured
 * cells + coordinates), for checking stretch and orientation. */
export function uvTestGridSvg(size = 1024, cells = 8, colorGrid = true): string {
  const cell = size / cells;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
  ];
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const hue = Math.round(((x + y * cells) / (cells * cells)) * 360);
      const fill = colorGrid
        ? `hsl(${hue} 65% ${(x + y) % 2 === 0 ? 55 : 40}%)`
        : (x + y) % 2 === 0
          ? '#cccccc'
          : '#666666';
      parts.push(
        `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="${fill}"/>`,
      );
      if (colorGrid)
        parts.push(
          `<text x="${x * cell + cell / 2}" y="${y * cell + cell / 2}" font-family="sans-serif" font-size="${cell / 4}" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${x},${cells - 1 - y}</text>`,
        );
    }
  parts.push('</svg>');
  return parts.join('');
}
