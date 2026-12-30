import type { BlenderMesh, BlenderUvMap, Vec2, Vec3 } from '../scene-types';
import { clamp } from './clamp';
import { dot3 } from './dot3';
import { faceAreaUv } from './face-area-uv';
import { faceArea3d } from './face-area3d';
import { islandBounds } from './island-bounds';
import { meshBounds } from './mesh-bounds';
import { normalizeUvData } from './normalize-uv-data';
import { normalize3 } from './normalize3';
import { sub3 } from './sub3';
import { uvIslands } from './uv-islands';
import type { UvStatistics } from './uv-statistics-types';
import { EPS } from './uv-unwrap-types';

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
