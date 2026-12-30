import type { BlenderMesh, BlenderUvData, BlenderUvMap, Vec2 } from '../scene-types';
import { clamp } from './clamp';
import { edgeKey } from './edge-key';

/** Repair UV data alignment: every map gets one UV per face corner,
 * indices clamp into range, seams dedupe + sort. Creates a default
 * "UVMap" (reset layout) when absent. */
export function normalizeUvData(mesh: BlenderMesh): BlenderUvData {
  const raw = mesh.uv;
  const maps: BlenderUvMap[] = (raw?.maps?.length ? raw.maps : [{ name: 'UVMap', uvs: [] }]).map(
    (map, mapIndex) => ({
      name: (map.name ?? '').trim() || `UVMap${mapIndex === 0 ? '' : `.${mapIndex}`}`,
      uvs: mesh.faces.map((face, faceIndex) =>
        face.map((_, corner) => {
          const uv = map.uvs?.[faceIndex]?.[corner];
          return [
            Number.isFinite(uv?.[0]) ? (uv as Vec2)[0] : 0,
            Number.isFinite(uv?.[1]) ? (uv as Vec2)[1] : 0,
          ] as Vec2;
        }),
      ),
      pinned: mesh.faces.map((face, faceIndex) =>
        face.map((_, corner) => map.pinned?.[faceIndex]?.[corner] === true),
      ),
    }),
  );
  const seamSet = new Set<string>();
  const seams: Array<[number, number]> = [];
  for (const seam of raw?.seams ?? []) {
    const [a, b] = seam;
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a === b ||
      a < 0 ||
      b < 0 ||
      a >= mesh.vertices.length ||
      b >= mesh.vertices.length
    )
      continue;
    const pair: [number, number] = a < b ? [a, b] : [b, a];
    const key = edgeKey(pair[0], pair[1]);
    if (!seamSet.has(key)) {
      seamSet.add(key);
      seams.push(pair);
    }
  }
  seams.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return {
    maps,
    activeIndex: clamp(Math.round(raw?.activeIndex ?? 0), 0, maps.length - 1),
    renderIndex: clamp(Math.round(raw?.renderIndex ?? 0), 0, maps.length - 1),
    seams,
  };
}
