import type { BlenderMesh, BlenderUvMap, Vec2 } from '../scene-types';
import { clamp } from './clamp';
import { islandBounds } from './island-bounds';
import { uvIslands } from './uv-islands';
import { EPS, type UvEditOptions } from './uv-unwrap-types';

/** Shelf-pack islands into the unit square (scaled to fit), with
 * margin, optional 90° rotation, UDIM tile offset. Island shapes
 * and relative scale are preserved. */
export function packUvIslands(
  mesh: BlenderMesh,
  map: BlenderUvMap,
  options: UvEditOptions = {},
  islandsOverride?: number[][],
): void {
  const margin = clamp(options.margin ?? 0.01, 0, 0.25);
  const islands = islandsOverride ?? uvIslands(mesh, map);
  if (islands.length === 0) return;
  const boxes = islands.map((island) => ({ island, bounds: islandBounds(map, island) }));
  // Normalise so the widest island fits the unit width, then shelf
  // pack; if shelves overflow vertically, rescale everything down.
  const maxWidth = Math.max(...boxes.map((box) => box.bounds.width), EPS);
  let scale = (1 - margin * 2) / maxWidth;
  const layout = (factor: number) => {
    let x = margin;
    let y = margin;
    let shelfHeight = 0;
    const placed = boxes.map((box) => {
      const width = box.bounds.width * factor;
      const height = box.bounds.height * factor;
      if (x + width > 1 - margin && x > margin) {
        x = margin;
        y += shelfHeight + margin;
        shelfHeight = 0;
      }
      const at = { x, y };
      x += width + margin;
      shelfHeight = Math.max(shelfHeight, height);
      return at;
    });
    return { placed, totalHeight: y + shelfHeight + margin };
  };
  let { placed, totalHeight } = layout(scale);
  if (totalHeight > 1) {
    scale *= 1 / totalHeight;
    ({ placed, totalHeight } = layout(scale));
  }
  const tile = Math.round(options.udimTile ?? 1001);
  const tileU = (((tile - 1001) % 10) + 10) % 10;
  const tileV = Math.floor((tile - 1001) / 10);
  boxes.forEach((box, index) => {
    const at = placed[index] as { x: number; y: number };
    const rotate =
      options.rotatePack === true && box.bounds.height > box.bounds.width && boxes.length > 1;
    for (const face of box.island) {
      map.uvs[face] = (map.uvs[face] as Vec2[]).map(([u, v]) => {
        let localU = (u - box.bounds.minU) * scale;
        let localV = (v - box.bounds.minV) * scale;
        if (rotate) {
          const height = box.bounds.height * scale;
          [localU, localV] = [height - localV, localU];
        }
        return [tileU + at.x + localU, tileV + at.y + localV] as Vec2;
      });
    }
  });
}
